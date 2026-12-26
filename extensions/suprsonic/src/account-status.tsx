import {
  Action,
  ActionPanel,
  Detail,
  Icon,
  openExtensionPreferences,
  showToast,
  Toast,
} from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { ConnectView } from "./components/ConnectView";
import {
  BASE_URL,
  clearStoredApiKey,
  fetchAccount,
  PRO_TRIAL_URL,
  resolveApiKey,
  STARTER_PACK_URL,
} from "./lib/suprsonic";

export default function AccountStatusCommand() {
  const {
    data: state,
    isLoading,
    revalidate,
  } = usePromise(async () => {
    const key = await resolveApiKey();
    if (!key) return { connected: false as const };
    const account = await fetchAccount(key);
    if (!account) return { connected: false as const, invalid: true };
    return { connected: true as const, account };
  }, []);

  if (!isLoading && (!state || !state.connected)) {
    return <ConnectView onConnected={revalidate} />;
  }

  const acct = state?.connected ? state.account : undefined;
  const credits =
    typeof acct?.credits === "number"
      ? acct.credits.toLocaleString("en-US")
      : "0";
  const markdown = [
    "# Suprsonic Account",
    "",
    `- **Account:** ${acct?.email || "Connected"}`,
    `- **Plan:** ${acct?.plan || "free"}`,
    `- **Credits Remaining:** ${credits}`,
    "",
    "Failed API calls cost 0 credits. Your key also works in the Suprsonic Homebrew CLI, VS Code extension, and Hosted MCP server (`https://suprsonic.ai/v1/mcp`).",
  ].join("\n");

  return (
    <Detail
      isLoading={isLoading}
      markdown={markdown}
      actions={
        <ActionPanel>
          <Action
            title="Refresh Balance"
            icon={Icon.ArrowClockwise}
            onAction={revalidate}
          />
          <Action.OpenInBrowser
            title="Start Free 7-Day Pro Trial ($0 Today)"
            icon={Icon.Stars}
            url={PRO_TRIAL_URL}
          />
          <Action.OpenInBrowser
            title="Buy 500 Non-Expiring Credits ($9)"
            icon={Icon.CreditCard}
            url={STARTER_PACK_URL}
          />
          <Action.OpenInBrowser
            title="Open Suprsonic API Dashboard"
            icon={Icon.Globe}
            url={`${BASE_URL}/app/api`}
          />
          <Action
            title="Open Extension Preferences"
            icon={Icon.Gear}
            onAction={openExtensionPreferences}
          />
          <Action
            title="Sign out of Raycast"
            icon={Icon.Logout}
            style={Action.Style.Destructive}
            onAction={async () => {
              await clearStoredApiKey();
              await showToast({
                style: Toast.Style.Success,
                title: "Signed out of Suprsonic in Raycast",
              });
              revalidate();
            }}
          />
        </ActionPanel>
      }
    />
  );
}
