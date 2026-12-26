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

export default function EnrichCompanyCommand() {
  const {
    data: apiKey,
    isLoading: checkingKey,
    revalidate,
  } = usePromise(resolveApiKey, []);
  const [isLoading, setIsLoading] = useState(false);
  const [companyData, setCompanyData] = useState<{
    domain: string;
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

  async function handleSubmit(values: { domain: string }) {
    const domain = values.domain
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "");
    if (!domain || !domain.includes(".")) {
      await showToast({
        style: Toast.Style.Failure,
        title: "Enter a valid company domain (e.g. stripe.com)",
      });
      return;
    }
    setIsLoading(true);
    try {
      const toast = await showToast({
        style: Toast.Style.Animated,
        title: `Enriching ${domain}...`,
      });
      const { data } = await callAgent<Record<string, unknown>>("companies", {
        domain,
      });
      setCompanyData({ domain, data });
      toast.style = Toast.Style.Success;
      toast.title = `Enriched ${domain}`;
    } catch (err) {
      if (err instanceof SuprsonicApiError && err.status === 402) {
        setBillingErr({ message: err.message, links: err.billingLinks });
        return;
      }
      await showToast({
        style: Toast.Style.Failure,
        title: "Enrichment failed",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsLoading(false);
    }
  }

  if (companyData) {
    const json = JSON.stringify(companyData.data, null, 2);
    const name = String(
      companyData.data.name ||
        companyData.data.company_name ||
        companyData.domain,
    );
    const desc = String(
      companyData.data.description || companyData.data.summary || "",
    );
    const markdown = `# ${name}\n\n${desc ? `${desc}\n\n` : ""}\`\`\`json\n${json}\n\`\`\``;
    return (
      <Detail
        markdown={markdown}
        navigationTitle={name}
        actions={
          <ActionPanel>
            <Action.CopyToClipboard title="Copy JSON" content={json} />
            <Action.OpenInBrowser
              title="Open Website"
              url={`https://${companyData.domain}`}
            />
            <Action
              title="Enrich Another Company"
              icon={Icon.Building}
              onAction={() => setCompanyData(null)}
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
            title="Enrich Company"
            icon={Icon.Building}
            onSubmit={handleSubmit}
          />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="domain"
        title="Company Domain"
        placeholder="stripe.com"
      />
    </Form>
  );
}
