import fs from "node:fs";
import os from "node:os";
import path from "node:path";

async function main() {
  const easCliRoot =
    process.env.EAS_CLI_ROOT ||
    path.join(process.env.APPDATA || "", "npm/node_modules/eas-cli");
  const statePath = process.env.EXPO_STATE_PATH || path.join(os.homedir(), ".expo/state.json");
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const sessionSecret = state.auth.sessionSecret;

  const { createGraphqlClient } = require(path.join(
    easCliRoot,
    "build/commandUtils/context/contextUtils/createGraphqlClient",
  ));
  const { UserQuery } = require(path.join(easCliRoot, "build/graphql/queries/UserQuery"));
  const AndroidGraphqlClient = require(path.join(
    easCliRoot,
    "build/credentials/android/api/GraphqlClient",
  ));

  const graphqlClient = createGraphqlClient({ accessToken: null, sessionSecret });
  const user = await UserQuery.currentUserAsync(graphqlClient);
  console.log("Logged into EAS as:", user.username);

  const preferredOwner = process.env.EAS_ACCOUNT;
  const account = preferredOwner
    ? user.accounts.find((a: any) => a.name === preferredOwner) ?? user.accounts[0]
    : user.accounts[0];

  const serviceAccountPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    path.resolve(__dirname, "../../mobile/firebase-service-account.json");
  const jsonKey = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));

  console.log("Uploading Google Service Account Key to EAS...");
  const gsaKey = await AndroidGraphqlClient.createGoogleServiceAccountKeyAsync(
    graphqlClient,
    account,
    jsonKey,
  );

  const appLookupParams = {
    account,
    projectName: "inboxzero",
    androidApplicationIdentifier: "com.inboxzero.app",
  };

  const appCredentials =
    await AndroidGraphqlClient.createOrGetExistingAndroidAppCredentialsWithBuildCredentialsAsync(
      graphqlClient,
      appLookupParams,
    );

  await AndroidGraphqlClient.updateAndroidAppCredentialsAsync(graphqlClient, appCredentials, {
    googleServiceAccountKeyForFcmV1Id: gsaKey.id,
  });

  console.log("Successfully linked FCM V1 key to com.inboxzero.app!");
}

main().catch((err) => {
  console.error("Error setting up FCM V1:", err);
  process.exit(1);
});
