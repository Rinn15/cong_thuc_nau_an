const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readMongoAddress, sameDatabase } = require("../server/migrate-atlas");

test("Atlas migration identifies the same database regardless of connection credentials", () => {
  const source = readMongoAddress(
    "mongodb+srv://source-user:source-pass@cluster.example/bep_nha_minh?retryWrites=true",
    "SOURCE_MONGODB_URI"
  );
  const target = readMongoAddress(
    "mongodb+srv://target-user:target-pass@cluster.example/bep_nha_minh?appName=app",
    "MONGODB_URI"
  );

  assert.equal(sameDatabase(source, target), true);
  assert.deepEqual(source, {
    host: "cluster.example",
    databaseName: "bep_nha_minh"
  });
});
