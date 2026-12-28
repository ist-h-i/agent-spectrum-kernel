# The threshold/receipt lifecycle runs once. The two-task case verifies
# opposite outcomes across roles through the real public classifier.
node --experimental-test-module-mocks --test \
  scripts/test-ask-personal-evolution-cli.mjs \
  scripts/test-ask-personal-evolution-cli-catalog24-v8.mjs
