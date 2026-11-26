import { expect } from "chai";
import { ethers } from "hardhat";

describe("PhishGuardRegistry", function () {
  async function deployFixture() {
    const [owner, authorized, unauthorized] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("PhishGuardRegistry");
    const registry = await Factory.deploy();
    await registry.waitForDeployment();
    return { registry, owner, authorized, unauthorized };
  }

  it("allows authorized scan recording, retrieval, pagination, and event emission", async function () {
    const { registry, owner, authorized } = await deployFixture();

    await expect(registry.setAuthorizedRecorder(authorized.address, true))
      .to.emit(registry, "RecorderAuthorizationUpdated")
      .withArgs(authorized.address, true);

    const scanIdHash = ethers.sha256(ethers.toUtf8Bytes("scan-101"));
    const urlHash = ethers.sha256(ethers.toUtf8Bytes("https://example.com/login"));
    const recordHash = ethers.sha256(ethers.toUtf8Bytes("canonical-payload-101"));

    await expect(
      registry
        .connect(authorized)
        .recordScan(scanIdHash, urlHash, recordHash, "Phishing", 92)
    ).to.emit(registry, "ScanRecorded");

    expect(await registry.scanExists(scanIdHash)).to.equal(true);
    expect(await registry.getTotalRecords()).to.equal(1n);

    const rec = await registry.getScan(scanIdHash);
    expect(rec.urlHash).to.equal(urlHash);
    expect(rec.recordHash).to.equal(recordHash);
    expect(rec.prediction).to.equal("Phishing");
    expect(rec.riskScore).to.equal(92);
    expect(rec.recorder).to.equal(authorized.address);

    const page = await registry.getRecordIds(0, 10);
    expect(page.length).to.equal(1);
    expect(page[0]).to.equal(scanIdHash);

    const emptyPage = await registry.getRecordIds(5, 10);
    expect(emptyPage.length).to.equal(0);

    expect(await registry.owner()).to.equal(owner.address);
  });

  it("rejects unauthorized accounts, duplicates, modified hashes, and invalid risk scores", async function () {
    const { registry, unauthorized } = await deployFixture();

    const scanIdHash = ethers.sha256(ethers.toUtf8Bytes("scan-202"));
    const urlHash = ethers.sha256(ethers.toUtf8Bytes("https://stanford.edu/"));
    const recordHash = ethers.sha256(ethers.toUtf8Bytes("canonical-payload-202"));

    await expect(
      registry
        .connect(unauthorized)
        .recordScan(scanIdHash, urlHash, recordHash, "Legitimate", 5)
    ).to.be.revertedWith("Caller is not an authorized recorder");

    await expect(
      registry.recordScan(scanIdHash, urlHash, recordHash, "Legitimate", 101)
    ).to.be.revertedWith("riskScore must be <= 100");

    await registry.recordScan(scanIdHash, urlHash, recordHash, "Legitimate", 5);

    await expect(
      registry.recordScan(scanIdHash, urlHash, recordHash, "Legitimate", 5)
    ).to.be.revertedWith("Duplicate scan record");

    const verifyMatch = await registry.verifyRecordHash(scanIdHash, recordHash);
    expect(verifyMatch.exists).to.equal(true);
    expect(verifyMatch.matches).to.equal(true);

    const tamperedHash = ethers.sha256(ethers.toUtf8Bytes("tampered-payload"));
    const verifyMismatch = await registry.verifyRecordHash(scanIdHash, tamperedHash);
    expect(verifyMismatch.exists).to.equal(true);
    expect(verifyMismatch.matches).to.equal(false);
    expect(verifyMismatch.storedRecordHash).to.equal(recordHash);
  });
});
