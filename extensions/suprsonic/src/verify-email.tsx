import {
  Action,
  ActionPanel,
  Detail,
  Form,
  Icon,
  showToast,
  Toast,
} from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useState } from "react";
import { ConnectView } from "./components/ConnectView";
import { CreditsExhaustedView } from "./components/CreditsExhaustedView";
import {
  BillingLinks,
  callAgent,
  resolveApiKey,
  SuprsonicApiError,
} from "./lib/suprsonic";

export default function VerifyEmailCommand() {
  const {
    data: apiKey,
    isLoading: checkingKey,
    revalidate,
  } = usePromise(resolveApiKey, []);
  const [isLoading, setIsLoading] = useState(false);
  const [verdict, setVerdict] = useState<{
    email: string;
    data: Record<string, unknown>;
  } | null>(null);
  const [billingErr, setBillingErr] = useState<{
    message: string;
    links?: BillingLinks;
  } | null>(null);

  if (!checkingKey && !apiKey) {
    return <ConnectView onConnected={revalidate} />;
  }

  if (billingErr) {
    return (
      <CreditsExhaustedView
        message={billingErr.message}
        links={billingErr.links}
        onRetry={() => setBillingErr(null)}
      />
    );
  }

  async function handleSubmit(values: { email: string }) {
    const email = values.email.trim();
    if (!email || !email.includes("@")) {
      await showToast({
        style: Toast.Style.Failure,
        title: "Enter a valid email address",
      });
      return;
    }
    setIsLoading(true);
    try {
      const toast = await showToast({
        style: Toast.Style.Animated,
        title: `Verifying ${email}...`,
      });
      const { data } = await callAgent<Record<string, unknown>>(
        "email-verify",
        { email },
      );
      setVerdict({ email, data });
      toast.style = Toast.Style.Success;
      toast.title = "Verification complete";
    } catch (err) {
      if (err instanceof SuprsonicApiError && err.status === 402) {
        setBillingErr({ message: err.message, links: err.billingLinks });
        return;
      }
      await showToast({
        style: Toast.Style.Failure,
        title: "Verification failed",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsLoading(false);
    }
  }

  if (verdict) {
    const json = JSON.stringify(verdict.data, null, 2);
    const status = String(
      verdict.data.status ||
        verdict.data.result ||
        verdict.data.verdict ||
        "checked",
    );
    const markdown = `# ${verdict.email}\n\nStatus: **${status}**\n\n\`\`\`json\n${json}\n\`\`\``;
    return (
      <Detail
        markdown={markdown}
        navigationTitle={`Email Verification: ${verdict.email}`}
        actions={
          <ActionPanel>
            <Action.CopyToClipboard title="Copy Verdict JSON" content={json} />
            <Action.CopyToClipboard
              title="Copy Email Address"
              content={verdict.email}
            />
            <Action
              title="Verify Another Email"
              icon={Icon.Envelope}
              onAction={() => setVerdict(null)}
            />
          </ActionPanel>
        }
      />
    );
  }

  return (
    <Form
      isLoading={checkingKey || isLoading}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Verify Email (1 Credit)"
            icon={Icon.CheckCircle}
            onSubmit={handleSubmit}
          />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="email"
        title="Email Address"
        placeholder="support@suprsonic.ai"
      />
    </Form>
  );
}
