"""Web3.py integration with the upgraded PhishGuardRegistry Solidity contract."""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from web3 import Web3

from backend.app.core.config import get_settings
from backend.app.core.security import compute_canonical_record_hash, sha256_hex


def _to_bytes32(hex_str: str) -> bytes:
    clean = hex_str.lower().removeprefix("0x")
    if len(clean) != 64:
        raise ValueError("Hash must be a 32-byte (64 hex chars) SHA-256 digest.")
    return bytes.fromhex(clean)


def _format_0x(hex_val: bytes | str) -> str:
    if isinstance(hex_val, (bytes, bytearray)):
        return "0x" + bytes(hex_val).hex()
    s = str(hex_val)
    return s if s.startswith("0x") else f"0x{s}"


class BlockchainService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self._abi: list[dict[str, Any]] | None = None
        self._contract_address: str | None = None
        self._load_contract_metadata()

    def _load_contract_metadata(self) -> None:
        artifact_path = Path(self.settings.contract_artifact_path)
        env_address = self.settings.phishguard_contract_address.strip()
        if artifact_path.exists():
            data = json.loads(artifact_path.read_text(encoding="utf-8"))
            self._abi = data.get("abi")
            self._contract_address = env_address or data.get("address")
        else:
            self._contract_address = env_address or None

    def _get_web3(self) -> Web3:
        rpc_url = self.settings.eth_rpc_url.strip()
        if not rpc_url:
            raise ConnectionError("ETH_RPC_URL is not configured.")
        return Web3(Web3.HTTPProvider(rpc_url, request_kwargs={"timeout": 5}))

    def _get_contract(self, w3: Web3):
        self._load_contract_metadata()
        if not self._abi or not self._contract_address:
            raise RuntimeError("Smart contract ABI or deployed address is unavailable.")
        checksum_addr = Web3.to_checksum_address(self._contract_address)
        code = w3.eth.get_code(checksum_addr)
        if not code or len(code) == 0:
            raise RuntimeError(f"No contract deployed at {checksum_addr} on connected Ethereum RPC.")
        return w3.eth.contract(address=checksum_addr, abi=self._abi)

    def get_status(self) -> dict[str, Any]:
        try:
            w3 = self._get_web3()
            if not w3.is_connected():
                raise ConnectionError("Ethereum RPC node is unreachable.")
            chain_id = int(w3.eth.chain_id)
            latest_block = int(w3.eth.block_number)
            contract = self._get_contract(w3)
            total_records = int(contract.functions.getTotalRecords().call())
            return {
                "connected": True,
                "networkName": self.settings.eth_network_name,
                "chainId": chain_id,
                "contractAddress": contract.address,
                "totalRecordedScans": total_records,
                "latestBlock": latest_block,
                "isLocalDevNetwork": chain_id == 31337,
                "message": "Connected to Ethereum RPC and PhishGuardRegistry contract.",
            }
        except Exception as exc:  # noqa: BLE001
            self._load_contract_metadata()
            return {
                "connected": False,
                "networkName": self.settings.eth_network_name,
                "chainId": None,
                "contractAddress": self._contract_address,
                "totalRecordedScans": None,
                "latestBlock": None,
                "isLocalDevNetwork": True,
                "message": str(exc),
            }

    def record_scan(
        self,
        *,
        scan_id: str,
        url_hash: str,
        prediction: str,
        risk_score: int,
        model_version: str,
        created_at_iso: str,
    ) -> dict[str, Any]:
        w3 = self._get_web3()
        if not w3.is_connected():
            raise ConnectionError("Ethereum RPC node is offline.")
        contract = self._get_contract(w3)

        scan_id_hash_hex = sha256_hex(scan_id)
        record_hash_hex = compute_canonical_record_hash(
            scan_id=scan_id,
            url_hash=url_hash,
            prediction=prediction,
            risk_score=risk_score,
            model_version=model_version,
            created_at_iso=created_at_iso,
        )

        scan_id_b32 = _to_bytes32(scan_id_hash_hex)
        url_b32 = _to_bytes32(url_hash)
        record_b32 = _to_bytes32(record_hash_hex)

        if contract.functions.scanExists(scan_id_b32).call():
            raise ValueError("Scan has already been recorded on-chain.")

        fn_call = contract.functions.recordScan(
            scan_id_b32,
            url_b32,
            record_b32,
            prediction,
            int(risk_score),
        )

        t0 = time.perf_counter()
        private_key = self.settings.deployer_private_key.strip()
        if private_key:
            account = w3.eth.account.from_key(private_key)
            tx = fn_call.build_transaction(
                {
                    "from": account.address,
                    "nonce": w3.eth.get_transaction_count(account.address),
                    "chainId": w3.eth.chain_id,
                }
            )
            signed = w3.eth.account.sign_transaction(tx, private_key=private_key)
            tx_hash_bytes = w3.eth.send_raw_transaction(signed.raw_transaction)
        else:
            accounts = w3.eth.accounts
            if not accounts:
                raise RuntimeError("No Ethereum account or private key configured.")
            tx_hash_bytes = fn_call.transact({"from": accounts[0]})

        receipt = w3.eth.wait_for_transaction_receipt(tx_hash_bytes, timeout=30)
        duration_sec = round(time.perf_counter() - t0, 4)

        tx_hash_hex = _format_0x(receipt["transactionHash"])
        block = w3.eth.get_block(receipt["blockNumber"])
        block_ts = datetime.fromtimestamp(int(block["timestamp"]), tz=timezone.utc)

        return {
            "scanIdHash": _format_0x(scan_id_hash_hex),
            "urlHash": _format_0x(url_hash),
            "recordHash": _format_0x(record_hash_hex),
            "transactionHash": tx_hash_hex,
            "blockNumber": int(receipt["blockNumber"]),
            "chainId": int(w3.eth.chain_id),
            "contractAddress": contract.address,
            "status": "confirmed" if receipt["status"] == 1 else "failed",
            "gasUsed": int(receipt["gasUsed"]),
            "confirmationDuration": duration_sec,
            "recordedAt": block_ts,
        }

    def verify_scan_integrity(
        self,
        *,
        scan_id: str,
        url_hash: str,
        prediction: str,
        risk_score: int,
        model_version: str,
        created_at_iso: str,
    ) -> dict[str, Any]:
        w3 = self._get_web3()
        if not w3.is_connected():
            raise ConnectionError("Ethereum RPC node is offline.")
        contract = self._get_contract(w3)

        scan_id_hash_hex = sha256_hex(scan_id)
        recomputed_hash = compute_canonical_record_hash(
            scan_id=scan_id,
            url_hash=url_hash,
            prediction=prediction,
            risk_score=risk_score,
            model_version=model_version,
            created_at_iso=created_at_iso,
        )

        exists, matches, stored_bytes = contract.functions.verifyRecordHash(
            _to_bytes32(scan_id_hash_hex),
            _to_bytes32(recomputed_hash),
        ).call()

        if not exists:
            return {
                "verified": False,
                "status": "unavailable",
                "scanIdHash": _format_0x(scan_id_hash_hex),
                "recomputedHash": _format_0x(recomputed_hash),
                "storedBlockchainHash": None,
                "message": "Scan record is not found on the smart contract.",
            }

        stored_hex = _format_0x(stored_bytes)
        if matches:
            return {
                "verified": True,
                "status": "confirmed",
                "scanIdHash": _format_0x(scan_id_hash_hex),
                "recomputedHash": _format_0x(recomputed_hash),
                "storedBlockchainHash": stored_hex,
                "message": "Integrity verified: recomputed SHA-256 hash matches immutable smart contract hash.",
            }
        return {
            "verified": False,
            "status": "mismatch",
            "scanIdHash": _format_0x(scan_id_hash_hex),
            "recomputedHash": _format_0x(recomputed_hash),
            "storedBlockchainHash": stored_hex,
            "message": "Integrity mismatch: record hash differs from the hash anchored on-chain.",
        }

    def get_transaction_details(self, tx_hash: str) -> dict[str, Any]:
        w3 = self._get_web3()
        if not w3.is_connected():
            raise ConnectionError("Ethereum RPC node is offline.")
        contract = self._get_contract(w3)

        receipt = w3.eth.get_transaction_receipt(tx_hash)
        logs = contract.events.ScanRecorded().process_receipt(receipt)
        if not logs:
            raise ValueError("Transaction did not emit a PhishGuardRegistry ScanRecorded event.")
        args = logs[0]["args"]
        return {
            "transactionHash": _format_0x(receipt["transactionHash"]),
            "blockNumber": int(receipt["blockNumber"]),
            "gasUsed": int(receipt["gasUsed"]),
            "status": "confirmed" if receipt["status"] == 1 else "failed",
            "scanIdHash": _format_0x(args["scanIdHash"]),
            "urlHash": _format_0x(args["urlHash"]),
            "recordHash": _format_0x(args["recordHash"]),
            "prediction": str(args["prediction"]),
            "riskScore": int(args["riskScore"]),
            "timestamp": datetime.fromtimestamp(int(args["timestamp"]), tz=timezone.utc).isoformat(),
            "recorder": str(args["recorder"]),
        }
