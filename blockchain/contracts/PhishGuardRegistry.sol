// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title PhishGuardRegistry
 * @notice Append-only, tamper-evident Ethereum registry storing cryptographic scan
 *         hashes and ML phishing predictions. Only authorized recorder accounts can submit
 *         records, duplicates are rejected, and existing records cannot be modified or deleted.
 */
contract PhishGuardRegistry {
    struct ScanRecord {
        bytes32 scanIdHash;
        bytes32 urlHash;
        bytes32 recordHash;
        string prediction;
        uint8 riskScore;
        uint256 timestamp;
        address recorder;
    }

    address public owner;
    mapping(address => bool) public authorizedRecorders;

    bytes32[] private _scanIds;
    mapping(bytes32 => ScanRecord) private _records;
    mapping(bytes32 => bool) private _exists;

    event RecorderAuthorizationUpdated(address indexed account, bool authorized);
    event ScanRecorded(
        bytes32 indexed scanIdHash,
        bytes32 indexed urlHash,
        bytes32 recordHash,
        string prediction,
        uint8 riskScore,
        uint256 timestamp,
        address indexed recorder
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Caller is not contract owner");
        _;
    }

    modifier onlyAuthorized() {
        require(
            msg.sender == owner || authorizedRecorders[msg.sender],
            "Caller is not an authorized recorder"
        );
        _;
    }

    constructor() {
        owner = msg.sender;
        authorizedRecorders[msg.sender] = true;
        emit RecorderAuthorizationUpdated(msg.sender, true);
    }

    function setAuthorizedRecorder(address account, bool authorized) external onlyOwner {
        require(account != address(0), "Invalid recorder address");
        authorizedRecorders[account] = authorized;
        emit RecorderAuthorizationUpdated(account, authorized);
    }

    function recordScan(
        bytes32 scanIdHash,
        bytes32 urlHash,
        bytes32 recordHash,
        string calldata prediction,
        uint8 riskScore
    ) external onlyAuthorized {
        require(scanIdHash != bytes32(0), "scanIdHash cannot be zero");
        require(urlHash != bytes32(0), "urlHash cannot be zero");
        require(recordHash != bytes32(0), "recordHash cannot be zero");
        require(!_exists[scanIdHash], "Duplicate scan record");
        require(bytes(prediction).length > 0, "prediction cannot be empty");
        require(riskScore <= 100, "riskScore must be <= 100");

        uint256 blockTs = block.timestamp;
        _records[scanIdHash] = ScanRecord({
            scanIdHash: scanIdHash,
            urlHash: urlHash,
            recordHash: recordHash,
            prediction: prediction,
            riskScore: riskScore,
            timestamp: blockTs,
            recorder: msg.sender
        });
        _exists[scanIdHash] = true;
        _scanIds.push(scanIdHash);

        emit ScanRecorded(
            scanIdHash,
            urlHash,
            recordHash,
            prediction,
            riskScore,
            blockTs,
            msg.sender
        );
    }

    function scanExists(bytes32 scanIdHash) external view returns (bool) {
        return _exists[scanIdHash];
    }

    function getScan(bytes32 scanIdHash) external view returns (ScanRecord memory) {
        require(_exists[scanIdHash], "Scan record does not exist");
        return _records[scanIdHash];
    }

    function verifyRecordHash(
        bytes32 scanIdHash,
        bytes32 expectedRecordHash
    ) external view returns (bool exists, bool matches, bytes32 storedRecordHash) {
        if (!_exists[scanIdHash]) {
            return (false, false, bytes32(0));
        }
        bytes32 stored = _records[scanIdHash].recordHash;
        return (true, stored == expectedRecordHash, stored);
    }

    function getTotalRecords() external view returns (uint256) {
        return _scanIds.length;
    }

    function getRecordIds(
        uint256 offset,
        uint256 limit
    ) external view returns (bytes32[] memory ids) {
        uint256 total = _scanIds.length;
        if (offset >= total || limit == 0) {
            return new bytes32[](0);
        }
        uint256 end = offset + limit;
        if (end > total) {
            end = total;
        }
        uint256 count = end - offset;
        ids = new bytes32[](count);
        for (uint256 i = 0; i < count; i++) {
            ids[i] = _scanIds[offset + i];
        }
        return ids;
    }
}
