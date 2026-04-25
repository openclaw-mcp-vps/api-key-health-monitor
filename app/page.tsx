import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock3, ShieldAlert, Wallet } from "lucide-react";

import UnlockForm from "@/components/UnlockForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const faqItems = [
  {
    question: "How does this prevent surprise API bills?",
    answer:
      "The monitor tracks request and cost velocity per key, compares activity to historical baselines, and raises alerts when traffic or spend moves outside your thresholds so you can rotate keys before invoices climb."
  },
  {
    question: "What integrations are supported?",
    answer:
      "Stripe, OpenAI, AWS, and custom webhooks are supported out of the box. You can mix providers in one dashboard and apply different thresholds per key."
  },
  {
    question: "How does the paywall work?",
    answer:
      "Checkout runs on Stripe Payment Links. After purchase, Stripe webhook events register your billing email and you unlock the dashboard on this browser with that same email."
  },
  {
    question: "Can alerts go to Slack and email?",
    answer:
      "Yes. Configure SMTP credentials and Slack bot/channel variables to send anomaly alerts to both channels immediately after detection."
  }
];

const problems = [
  "API keys get copied into CI jobs, scripts, and side projects with no central visibility.",
  "Compromised keys are usually found after usage spikes and budget damage are already done.",
  "Ops teams rely on manual provider dashboards that don’t correlate risk across services."
];

const solutionBullets = [
  "Unified key inventory with per-provider thresholds for throughput, IP churn, and error rate.",
  "Webhook ingestion plus usage polling gives near real-time telemetry across Stripe, OpenAI, and AWS.",
  "Anomaly engine detects usage spikes, cost anomalies, and suspicious key access patterns.",
  "Slack/email incident routing closes the loop so responders get notified instantly."
];

export default function HomePage() {
  const stripePaymentLink = process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
      <header className="mb-16 rounded-2xl border border-[#273244] bg-[linear-gradient(145deg,#0f1724_0%,#0d1117_65%)] p-6 shadow-[0_30px_120px_-40px_rgba(34,211,238,0.45)] sm:p-10">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-5">
            <Badge tone="watch">API Security · $19/month</Badge>
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-slate-50 sm:text-5xl">
              Monitor API key usage before misuse turns into a billing incident.
            </h1>
            <p className="text-lg text-slate-300">
              API Key Health Monitor gives DevOps teams one security command center for every key across Stripe, OpenAI, AWS, and internal services.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <a href={stripePaymentLink} target="_blank" rel="noreferrer">
                  Start Monitoring for $19/mo
                  <ArrowRight className="ml-2 h-4 w-4" />
                </a>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/dashboard">Open Dashboard</Link>
              </Button>
            </div>
            <p className="text-sm text-slate-400">
              Buy button opens Stripe hosted checkout directly. No card details touch your app.
            </p>
          </div>

          <div className="w-full max-w-sm space-y-4 rounded-xl border border-[#273244] bg-[#101928] p-5">
            <p className="text-sm font-semibold text-slate-200">Unlock Dashboard After Checkout</p>
            <p className="text-sm text-slate-400">
              Enter the same billing email you used at Stripe checkout to enable paid access on this browser.
            </p>
            <UnlockForm />
          </div>
        </div>
      </header>

      <section className="mb-14 grid gap-4 md:grid-cols-3">
        {[
          {
            icon: Wallet,
            title: "Cost Shock Prevention",
            text: "Detect spend acceleration per key before monthly cloud invoices spike unexpectedly."
          },
          {
            icon: ShieldAlert,
            title: "Leak Response",
            text: "Spot suspicious key usage from new IP ranges and trigger immediate rotation workflows."
          },
          {
            icon: Clock3,
            title: "Real-Time Visibility",
            text: "Live charts and alerts keep teams ahead of security and reliability incidents."
          }
        ].map((item) => (
          <Card key={item.title}>
            <CardHeader>
              <item.icon className="h-5 w-5 text-cyan-300" />
              <CardTitle>{item.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription>{item.text}</CardDescription>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="mb-14 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>The Problem</CardTitle>
            <CardDescription>
              Teams only realize key exposure when dashboards are already red and costs are locked in.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {problems.map((problem) => (
              <div key={problem} className="flex items-start gap-2 text-slate-300">
                <ShieldAlert className="mt-0.5 h-4 w-4 text-rose-300" />
                <p>{problem}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>The Solution</CardTitle>
            <CardDescription>
              Automated anomaly detection with response-ready alerting gives teams time to act.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {solutionBullets.map((item) => (
              <div key={item} className="flex items-start gap-2 text-slate-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-300" />
                <p>{item}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <section className="mb-14">
        <Card className="border-cyan-500/30 bg-[linear-gradient(150deg,#101d2b_0%,#0d1117_60%)]">
          <CardHeader>
            <CardTitle>Simple Pricing</CardTitle>
            <CardDescription>
              One plan for indie developers and DevOps teams who need immediate API key visibility.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-4xl font-bold text-slate-50">$19<span className="text-lg text-slate-400">/month</span></p>
              <p className="mt-2 text-sm text-slate-300">
                Unlimited monitored keys, webhook ingestion, anomaly alerts, and dashboard access.
              </p>
            </div>
            <Button asChild size="lg">
              <a href={stripePaymentLink} target="_blank" rel="noreferrer">
                Buy on Stripe
              </a>
            </Button>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold text-slate-50">FAQ</h2>
        <div className="grid gap-4">
          {faqItems.map((item) => (
            <Card key={item.question}>
              <CardHeader>
                <CardTitle className="text-base">{item.question}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-sm leading-relaxed text-slate-300">
                  {item.answer}
                </CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}
