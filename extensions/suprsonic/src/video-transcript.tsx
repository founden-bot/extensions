import {
  Action,
  ActionPanel,
  Clipboard,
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

interface VideoInfoResult {
  title?: string;
  captions?: string | { text?: string; transcript?: string };
  transcript?: string;
}

export default function VideoTranscriptCommand() {
  const {
    data: apiKey,
    isLoading: checkingKey,
    revalidate,
  } = usePromise(resolveApiKey, []);
  const { data: clipboardUrl, isLoading: readingClipboard } =
    usePromise(async () => {
      const text = (await Clipboard.readText())?.trim() || "";
      return /(youtube\.com|youtu\.be|tiktok\.com)/i.test(text) ? text : "";
    }, []);

  const [isLoading, setIsLoading] = useState(false);
  const [transcript, setTranscript] = useState<{
    title: string;
    text: string;
    url: string;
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

  async function handleSubmit(values: {
    url: string;
    lang: string;
    timestamps: boolean;
  }) {
    const url = values.url.trim();
    if (!url) {
      await showToast({
        style: Toast.Style.Failure,
        title: "Enter a YouTube or TikTok video URL",
      });
      return;
    }
    setIsLoading(true);
    try {
      const toast = await showToast({
        style: Toast.Style.Animated,
        title: "Fetching video transcript...",
      });
      const { data } = await callAgent<VideoInfoResult>("video-info", {
        url,
        captions: values.lang.trim() || "en",
        caption_times: values.timestamps,
      });
      const text =
        typeof data.captions === "string"
          ? data.captions
          : data.captions?.text ||
            data.captions?.transcript ||
            data.transcript ||
            "";
      if (!text.trim()) {
        toast.style = Toast.Style.Failure;
        toast.title = "No captions available for this video";
        toast.message = "0 credits charged.";
        return;
      }
      setTranscript({
        title: data.title || "Video Transcript",
        text: text.trim(),
        url,
      });
      toast.style = Toast.Style.Success;
      toast.title = "Transcript ready";
    } catch (err) {
      if (err instanceof SuprsonicApiError && err.status === 402) {
        setBillingErr({ message: err.message, links: err.billingLinks });
        return;
      }
      await showToast({
        style: Toast.Style.Failure,
        title: "Transcript failed",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsLoading(false);
    }
  }

  if (transcript) {
    const markdown = `# ${transcript.title}\n\n${transcript.text}`;
    return (
      <Detail
        markdown={markdown}
        navigationTitle={transcript.title}
        actions={
          <ActionPanel>
            <Action.CopyToClipboard
              title="Copy Transcript"
              content={transcript.text}
            />
            <Action.Paste title="Paste Transcript" content={transcript.text} />
            <Action.OpenInBrowser title="Open Video" url={transcript.url} />
            <Action
              title="Fetch Another Video"
              icon={Icon.Video}
              onAction={() => setTranscript(null)}
            />
          </ActionPanel>
        }
      />
    );
  }

  // A field takes its default once, when it first appears, so the form waits for the clipboard.
  if (readingClipboard) return <Form isLoading />;

  return (
    <Form
      isLoading={checkingKey || isLoading}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Get Transcript (1 Credit)"
            icon={Icon.Text}
            onSubmit={handleSubmit}
          />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="url"
        title="Video URL"
        placeholder="https://www.youtube.com/watch?v=jNQXAC9IVRw"
        defaultValue={clipboardUrl || ""}
      />
      <Form.TextField
        id="lang"
        title="Caption Language"
        placeholder="en"
        defaultValue="en"
      />
      <Form.Checkbox
        id="timestamps"
        label="Include timestamps"
        defaultValue={true}
      />
    </Form>
  );
}
