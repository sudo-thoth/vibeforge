import { callOpenAIJSON } from "@/lib/openai";
import { ensureGeneratedProjectSupportFiles } from "@/lib/generatedFiles";
import { developerPrompt } from "@/lib/prompts/developerPrompt";
import type { ApiIntegration, ArchitecturePlan, GeneratedFile, ProductSpec, UiPlan } from "@/types";

function safeIdentifier(value: string) {
  const cleaned = value.replace(/[^a-zA-Z0-9]+/g, " ").trim();
  return cleaned || "Vibe App";
}

interface DeveloperDirective {
  mode: "initial" | "revision";
  request: string;
  originalIdea?: string;
  previousAppCode?: string;
  historicalRequests?: string[];
  attachmentNames?: string[];
  attachmentSummaries?: string[];
  answeredContext?: string[];
}

function combinedDirectiveText(directive?: DeveloperDirective) {
  if (!directive) {
    return "";
  }

  return [
    directive.request,
    directive.originalIdea,
    ...(directive.historicalRequests ?? []),
    ...(directive.attachmentNames ?? []),
    ...(directive.attachmentSummaries ?? []),
    ...(directive.answeredContext ?? [])
  ]
    .filter(Boolean)
    .join(" ");
}

function directiveRequirementLabels(directive?: DeveloperDirective) {
  const text = combinedDirectiveText(directive).toLowerCase();
  const requirements: string[] = [];

  if (/modern|minimal|colorful|colourful|rounded|sleek|polish|visual|ui|ux|screenshot|photo|reference|inspiration/.test(text)) {
    requirements.push("visual-redesign");
  }
  if (/full width|whole width|wide|layout|move|below|modal|popup|pop-up|jumbled|overlap|crowded/.test(text)) {
    requirements.push("layout-change");
  }
  if (/edit|editable|update/.test(text)) {
    requirements.push("edit-flow");
  }
  if (/delete|remove/.test(text)) {
    requirements.push("delete-flow");
  }
  if (/autocomplete|auto-complete|autosuggest|auto-suggest|suggestion|suggest/.test(text)) {
    requirements.push("autocomplete-flow");
  }
  if (/autofill|auto-fill|infer|prefill|pre-fill/.test(text)) {
    requirements.push("autofill-flow");
  }
  if (/database|third-party|api|lookup|search|provider|rxnav|openfda/.test(text)) {
    requirements.push("lookup-integration");
  }
  if (/interaction|incompatible|conflict|warning|alert|risk|safety/.test(text)) {
    requirements.push("warning-flow");
  }
  if (/calendar|schedule|weekly|seven[- ]day|7[- ]day|all seven days/.test(text)) {
    requirements.push("schedule-view");
  }

  return requirements;
}

const directiveEvidencePatterns: Record<string, RegExp[]> = {
  "visual-redesign": [/rounded-(?:2xl|3xl|full|\[)/i, /bg-gradient|from-|to-|shadow-xl|backdrop-blur/i],
  "layout-change": [/grid|flex|modal|dialog|fixed inset|full-width|w-full|col-span/i],
  "edit-flow": [/edit|update/i],
  "delete-flow": [/delete|remove|trash/i],
  "autocomplete-flow": [/autocomplete|suggest|datalist|combobox|filter/i],
  "autofill-flow": [/autofill|autoFill|infer|prefill|hydrate|apply.*reference/i],
  "lookup-integration": [/axios|get\(|fetch\(|import\.meta\.env|database|lookup|api/i],
  "warning-flow": [/warning|alert|risk|conflict|interaction|incompatible/i],
  "schedule-view": [/calendar|schedule|week|day/i]
};

function missingDirectiveEvidence(app: string, directive?: DeveloperDirective) {
  return directiveRequirementLabels(directive).filter((label) => {
    const patterns = directiveEvidencePatterns[label] ?? [];
    return !patterns.every((pattern) => pattern.test(app));
  });
}

function codeSimilarity(previousCode: string | undefined, nextCode: string) {
  if (!previousCode || previousCode.length < 1000 || nextCode.length < 1000) {
    return 0;
  }

  const tokenize = (value: string) =>
    new Set((value.toLowerCase().match(/[a-z][a-z0-9_-]{2,}/g) ?? []).filter((token) => !["class", "const", "return", "function", "interface", "string", "number", "react"].includes(token)));
  const previousTokens = tokenize(previousCode);
  const nextTokens = tokenize(nextCode);
  if (previousTokens.size === 0 || nextTokens.size === 0) {
    return 0;
  }

  let overlap = 0;
  previousTokens.forEach((token) => {
    if (nextTokens.has(token)) {
      overlap += 1;
    }
  });

  return overlap / Math.min(previousTokens.size, nextTokens.size);
}

function appTemplate(
  spec: ProductSpec,
  uiPlan: UiPlan,
  integrations: ApiIntegration[],
  architecturePlan: ArchitecturePlan,
  directive?: DeveloperDirective
) {
  const integrationPayload = integrations.length ? integrations : [];
  const appName = safeIdentifier(spec.appName);
  const directiveText = combinedDirectiveText(directive);
  const source = [
    spec.appName,
    spec.oneLiner,
    spec.coreProblem,
    ...spec.features,
    ...spec.primaryWorkflow,
    ...spec.successCriteria,
    uiPlan.visualDirection,
    ...uiPlan.components,
    ...uiPlan.interactionNotes,
    ...architecturePlan.dataModel,
    directiveText
  ].join("\n");
  const requirements = directiveRequirementLabels(directive);
  const lowerSource = source.toLowerCase();
  const wantsSchedule = /schedule|calendar|weekly|daily|time|reminder|alert|appointment|booking|timeline/.test(lowerSource) || requirements.includes("schedule-view");
  const wantsLookup = /database|lookup|reference|library|api|search|provider|catalog|autocomplete|suggest/.test(lowerSource) || requirements.includes("lookup-integration") || requirements.includes("autocomplete-flow");
  const wantsWarnings = /warning|alert|risk|conflict|interaction|compatib|critical|safety/.test(lowerSource) || requirements.includes("warning-flow");
  const wantsAutofill = /autofill|auto-fill|infer|pre-fill|prefill|suggest/.test(lowerSource) || requirements.includes("autofill-flow");
  const wantsVisualReference = /modern|minimal|color|rounded|sleek|mobile|reference|screenshot|example/.test(lowerSource) || requirements.includes("visual-redesign");

  const cleanLabel = (value: string) =>
    safeIdentifier(value)
      .replace(/^(add|edit|delete|show|view|track|log|create|update|review|manage|support|allow|include)\s+/i, "")
      .replace(/\b(feature backed data shape|domain entities|entities|fields|field|data|shape|workflow|screen|component)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
  const titleCase = (value: string) =>
    cleanLabel(value)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 5)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  const unique = (values: string[]) => Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
  const splitCandidates = source
    .split(/[\n.;]+|,\s+|\s+and\s+/i)
    .map((value) => value.trim())
    .filter(Boolean);
  const fieldLabels = unique(
    splitCandidates
      .filter((value) => /(name|title|type|status|date|time|amount|unit|note|description|image|photo|profile|schedule|category|priority|alert|warning|database|brand|generic|formal|location|goal|frequency|route|instruction|detail)/i.test(value))
      .map(titleCase)
      .filter((value) => value.length > 2 && value.length < 38)
  ).slice(0, 8);
  const fallbackFields = ["Name", wantsSchedule ? "Scheduled Time" : "Priority", "Status", "Details", "Notes"];
  const fields = fieldLabels.length >= 3 ? fieldLabels : fallbackFields;
  const entitySeed = safeIdentifier(appName)
    .replace(/\b(app|application|tracker|dashboard|manager|platform|system|daily|weekly|web)\b/gi, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join(" ") || "Item";
  const itemLabel = entitySeed;
  const workflow = spec.primaryWorkflow.length ? spec.primaryWorkflow.slice(0, 6) : ["Create item", "Review saved items", "Update status"];
  const features = spec.features.length ? spec.features.slice(0, 8) : ["Create items", "Edit saved items", "Search and filter", "Persist locally"];
  const referenceLibrary = unique([
    ...features,
    ...uiPlan.components,
    ...splitCandidates.filter((value) => /(database|reference|suggest|search|lookup|option|profile|template|type|category)/i.test(value))
  ])
    .slice(0, 7)
    .map((label, index) => ({
      id: `ref-${index + 1}`,
      name: titleCase(label) || `${itemLabel} Option ${index + 1}`,
      description: `Reference option generated from the requirement: ${cleanLabel(label).slice(0, 120)}`,
      tag: ["Recommended", "Common", "Template", "Reference", "Verified", "Recent", "Optional"][index] || "Reference"
    }));
  const seedItems = features.slice(0, 4).map((feature, index) => ({
    id: `seed-${index + 1}`,
    status: index === 0 ? "attention" : index === 1 ? "complete" : "planned",
    accent: ["from-violet-500 to-indigo-500", "from-emerald-400 to-teal-500", "from-sky-400 to-blue-500", "from-rose-400 to-pink-500"][index] || "from-slate-500 to-slate-700",
    values: Object.fromEntries(
      fields.map((field, fieldIndex) => [
        field,
        fieldIndex === 0
          ? titleCase(feature).slice(0, 42) || `${itemLabel} ${index + 1}`
          : fieldIndex === 1 && wantsSchedule
            ? ["8:00 AM", "12:30 PM", "3:45 PM", "7:00 PM"][index] || "9:00 AM"
            : fieldIndex === 1
              ? ["High", "Medium", "Routine", "Optional"][index] || "Medium"
              : field.toLowerCase().includes("status")
                ? ["Needs review", "Complete", "Planned", "Active"][index] || "Planned"
                : `${field} for ${titleCase(feature).slice(0, 28)}`
      ])
    ),
    notes: spec.primaryWorkflow[index] || feature,
    createdAt: new Date(Date.now() - index * 86400000).toISOString()
  }));
  const palette = wantsVisualReference
    ? {
        page: "bg-[radial-gradient(circle_at_top_left,#eef2ff_0,#f8fbff_34%,#fff1f2_100%)]",
        hero: "bg-slate-950 text-white",
        primary: "bg-indigo-600 text-white hover:bg-indigo-500",
        soft: "bg-white/85 backdrop-blur"
      }
    : {
        page: "bg-slate-100",
        hero: "bg-slate-950 text-white",
        primary: "bg-slate-950 text-white hover:bg-slate-800",
        soft: "bg-white"
      };

  return `import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { motion } from "framer-motion";
import { create } from "zustand";
import {
  AlertTriangle,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Database,
  Edit3,
  Layers3,
  Loader2,
  Plus,
  RefreshCcw,
  Search,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

type ItemStatus = "planned" | "attention" | "complete";

interface GeneratedItem {
  id: string;
  status: ItemStatus;
  accent: string;
  values: Record<string, string>;
  notes: string;
  createdAt: string;
}

interface ReferenceOption {
  id: string;
  name: string;
  description: string;
  tag: string;
}

interface Integration {
  name: "OpenWeather" | "OpenAI" | "Spoonacular" | "Mapbox" | "Stripe";
  envVar: string;
  purpose: string;
  fallbackBehavior: string;
}

interface AppState {
  items: GeneratedItem[];
  upsertItem: (item: GeneratedItem) => void;
  removeItem: (id: string) => void;
  setStatus: (id: string, status: ItemStatus) => void;
  resetDemo: () => void;
}

const appName = ${JSON.stringify(appName)};
const oneLiner = ${JSON.stringify(spec.oneLiner)};
const itemLabel = ${JSON.stringify(itemLabel)};
const fields = ${JSON.stringify(fields, null, 2)};
const workflow = ${JSON.stringify(workflow, null, 2)};
const features = ${JSON.stringify(features, null, 2)};
const referenceLibrary: ReferenceOption[] = ${JSON.stringify(referenceLibrary, null, 2)};
const starterItems: GeneratedItem[] = ${JSON.stringify(seedItems, null, 2)};
const integrations: Integration[] = ${JSON.stringify(
    integrationPayload.map((integration) => ({
      name: integration.name,
      envVar: integration.envVar,
      purpose: integration.purpose,
      fallbackBehavior: integration.fallbackBehavior
    })),
    null,
    2
  )};
const palette = ${JSON.stringify(palette, null, 2)};
const wantsSchedule = ${JSON.stringify(wantsSchedule)};
const wantsLookup = ${JSON.stringify(wantsLookup)};
const wantsWarnings = ${JSON.stringify(wantsWarnings)};
const wantsAutofill = ${JSON.stringify(wantsAutofill)};

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return prefix + "-" + crypto.randomUUID();
  }
  return prefix + "-" + Math.random().toString(36).slice(2);
}

function readStoredItems() {
  try {
    const raw = window.localStorage.getItem("vibeforge-generated-items-" + appName);
    return raw ? (JSON.parse(raw) as GeneratedItem[]) : starterItems;
  } catch {
    return starterItems;
  }
}

function saveStoredItems(items: GeneratedItem[]) {
  try {
    window.localStorage.setItem("vibeforge-generated-items-" + appName, JSON.stringify(items));
  } catch {
    // The app remains usable when storage is unavailable or full.
  }
}

const useAppStore = create<AppState>((set) => ({
  items: typeof window === "undefined" ? starterItems : readStoredItems(),
  upsertItem: (item) =>
    set((state) => ({
      items: state.items.some((current) => current.id === item.id)
        ? state.items.map((current) => (current.id === item.id ? item : current))
        : [item, ...state.items]
    })),
  removeItem: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
  setStatus: (id, status) => set((state) => ({ items: state.items.map((item) => (item.id === id ? { ...item, status } : item)) })),
  resetDemo: () => set({ items: starterItems })
}));

function statusClasses(status: ItemStatus) {
  if (status === "complete") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "attention") return "border-rose-200 bg-rose-50 text-rose-800";
  return "border-indigo-200 bg-indigo-50 text-indigo-800";
}

function statusLabel(status: ItemStatus) {
  if (status === "complete") return "Complete";
  if (status === "attention") return "Needs attention";
  return "Planned";
}

async function loadLiveAssist(query: string) {
  const openAIProxy = import.meta.env.VITE_OPENAI_PROXY_URL as string | undefined;
  if (!openAIProxy) {
    return "Demo assist: use the reference library and saved " + itemLabel.toLowerCase() + " entries to keep this workflow specific.";
  }

  const response = await axios.post(openAIProxy, {
    messages: [
      { role: "system", content: "Return one concise product-specific suggestion." },
      { role: "user", content: query }
    ]
  });
  return response.data.content || response.data.message || "AI suggestion received.";
}

function blankValues() {
  return Object.fromEntries(fields.map((field) => [field, ""]));
}

function labelValue(item: GeneratedItem, fallback = itemLabel) {
  return item.values[fields[0]] || fallback;
}

function buildWarnings(values: Record<string, string>, existingItems: GeneratedItem[]) {
  if (!wantsWarnings) return [];
  const joined = Object.values(values).join(" ").toLowerCase();
  const warnings: string[] = [];
  existingItems.forEach((item) => {
    const current = Object.values(item.values).join(" ").toLowerCase();
    const firstValue = Object.values(values)[0]?.toLowerCase();
    if (firstValue && current.includes(firstValue)) {
      warnings.push("Possible duplicate or compatibility conflict with " + labelValue(item) + ".");
    }
  });
  if (/critical|risk|conflict|warning|urgent|incompatible/.test(joined)) {
    warnings.push("This entry contains a safety or conflict keyword. Review before saving.");
  }
  return warnings;
}

function AppForm({ editing, onClose }: { editing: GeneratedItem | null; onClose: () => void }) {
  const items = useAppStore((state) => state.items);
  const upsertItem = useAppStore((state) => state.upsertItem);
  const [values, setValues] = useState<Record<string, string>>(editing?.values ?? blankValues());
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [status, setStatus] = useState<ItemStatus>(editing?.status ?? "planned");
  const [query, setQuery] = useState("");
  const suggestions = referenceLibrary.filter((option) =>
    (option.name + " " + option.description + " " + option.tag).toLowerCase().includes(query.toLowerCase())
  );
  const warnings = buildWarnings(values, editing ? items.filter((item) => item.id !== editing.id) : items);

  function updateField(field: string, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setQuery(value);
  }

  function applyReference(option: ReferenceOption) {
    setValues((current) => {
      const next = { ...current };
      fields.forEach((field, index) => {
        if (!next[field] || wantsAutofill) {
          next[field] = index === 0 ? option.name : index === 1 ? option.tag : option.description;
        }
      });
      return next;
    });
    setNotes((current) => current || option.description);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    upsertItem({
      id: editing?.id || makeId("item"),
      status,
      accent: editing?.accent || ["from-violet-500 to-indigo-500", "from-emerald-400 to-teal-500", "from-sky-400 to-blue-500", "from-rose-400 to-pink-500"][items.length % 4],
      values,
      notes,
      createdAt: editing?.createdAt || new Date().toISOString()
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <motion.form
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        onSubmit={submit}
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[2rem] bg-white p-5 shadow-2xl md:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black text-slate-950">{editing ? "Edit " + itemLabel : "Add " + itemLabel}</h2>
            <p className="mt-1 text-slate-500">Fields are generated from this app's prompt, research, and revision requirements.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full bg-slate-100 p-3 text-slate-500 hover:bg-slate-200" aria-label="Close form">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_280px]">
          <div className="grid gap-4 md:grid-cols-2">
            {fields.map((field) => (
              <label key={field} className={field.toLowerCase().includes("note") || field.toLowerCase().includes("description") || field.toLowerCase().includes("detail") ? "md:col-span-2" : ""}>
                <span className="text-sm font-black text-slate-700">{field}</span>
                <input
                  value={values[field] ?? ""}
                  onChange={(event) => updateField(field, event.target.value)}
                  list="reference-options"
                  className="mt-2 w-full rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 font-semibold outline-none transition focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                  placeholder={"Enter " + field.toLowerCase()}
                />
              </label>
            ))}
            <label>
              <span className="text-sm font-black text-slate-700">Status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value as ItemStatus)} className="mt-2 w-full rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 font-semibold outline-none transition focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100">
                <option value="planned">Planned</option>
                <option value="attention">Needs attention</option>
                <option value="complete">Complete</option>
              </select>
            </label>
            <label className="md:col-span-2">
              <span className="text-sm font-black text-slate-700">Notes</span>
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} className="mt-2 w-full rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 font-semibold outline-none transition focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100" placeholder="Add context, instructions, or constraints" />
            </label>
          </div>

          <aside className="space-y-4">
            <div className="rounded-[1.75rem] border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 font-black text-slate-950"><Database className="h-4 w-4 text-indigo-500" /> Reference assist</div>
              <input value={query} onChange={(event) => setQuery(event.target.value)} className="mt-3 w-full rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold outline-none focus:border-indigo-300" placeholder="Search generated references" />
              <div className="mt-3 space-y-2">
                {(suggestions.length ? suggestions : referenceLibrary).slice(0, 4).map((option) => (
                  <button key={option.id} type="button" onClick={() => applyReference(option)} className="w-full rounded-2xl bg-white p-3 text-left text-sm shadow-sm transition hover:-translate-y-0.5 hover:bg-indigo-50">
                    <span className="font-black text-slate-900">{option.name}</span>
                    <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-700">{option.tag}</span>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{option.description}</p>
                  </button>
                ))}
              </div>
            </div>
            {warnings.length > 0 ? (
              <div className="rounded-[1.75rem] border border-amber-200 bg-amber-50 p-4 text-amber-950">
                <div className="flex items-center gap-2 font-black"><AlertTriangle className="h-4 w-4" /> Review before saving</div>
                <ul className="mt-2 space-y-2 text-sm leading-5">
                  {warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              </div>
            ) : null}
          </aside>
        </div>

        <datalist id="reference-options">
          {referenceLibrary.map((option) => <option key={option.id} value={option.name} />)}
        </datalist>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="rounded-full border border-slate-200 px-6 py-3 font-bold text-slate-600 transition hover:bg-slate-50">Cancel</button>
          <button className="rounded-full bg-slate-950 px-7 py-3 font-black text-white shadow-xl transition hover:-translate-y-0.5 hover:bg-indigo-600">Save {itemLabel}</button>
        </div>
      </motion.form>
    </div>
  );
}

function Hero({ onAdd, onAssist, isLoading }: { onAdd: () => void; onAssist: () => void; isLoading: boolean }) {
  return (
    <section className={"relative overflow-hidden rounded-[2.25rem] p-6 shadow-2xl md:p-8 " + palette.hero}>
      <div className="absolute right-8 top-6 h-28 w-28 rounded-full bg-fuchsia-400/30 blur-3xl" />
      <div className="absolute bottom-0 right-32 h-32 w-32 rounded-full bg-cyan-300/20 blur-3xl" />
      <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-indigo-100 ring-1 ring-white/10">
            <Sparkles className="h-4 w-4" /> Generated by VibeForge
          </div>
          <h1 className="text-4xl font-black tracking-tight md:text-6xl">{appName}</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-200">{oneLiner}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={onAssist} className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-3 font-bold text-white ring-1 ring-white/15 transition hover:bg-white/15">
            {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />} Assist
          </button>
          <button onClick={onAdd} className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 font-black text-slate-950 shadow-xl transition hover:-translate-y-0.5 hover:bg-indigo-50">
            <Plus className="h-5 w-5" /> Add {itemLabel}
          </button>
        </div>
      </div>
    </section>
  );
}

function WorkflowPanel() {
  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-5 shadow-xl shadow-slate-200/70 backdrop-blur md:p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-950">Primary workflow</h2>
          <p className="mt-1 text-slate-500">Generated from the prompt and PM research, not from a canned analytics layout.</p>
        </div>
        <Layers3 className="h-6 w-6 text-indigo-500" />
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {workflow.map((step, index) => (
          <div key={step} className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-600 text-sm font-black text-white">{index + 1}</div>
            <p className="text-sm font-semibold leading-6 text-slate-700">{step}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function SchedulePanel({ items }: { items: GeneratedItem[] }) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-5 shadow-xl shadow-slate-200/70 backdrop-blur md:p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-950">Schedule view</h2>
          <p className="mt-1 text-slate-500">A full-width generated schedule surface for time-based workflows.</p>
        </div>
        <CalendarDays className="h-6 w-6 text-indigo-500" />
      </div>
      <div className="mt-5 overflow-x-auto pb-2">
        <div className="grid min-w-[980px] grid-cols-7 gap-3">
          {days.map((day, dayIndex) => (
            <div key={day} className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-3">
              <div className="text-sm font-black text-slate-400">Day</div>
              <div className="text-xl font-black text-slate-950">{day}</div>
              <div className="mt-3 space-y-2">
                {items.slice(0, 3).map((item, index) => (
                  <div key={item.id + day} className="rounded-2xl bg-white p-3 shadow-sm">
                    <div className="text-xs font-black text-indigo-500">{item.values[fields.find((field) => /time|date|schedule/i.test(field)) || ""] || ["8:00 AM", "12:30 PM", "4:00 PM"][index]}</div>
                    <div className="mt-1 truncate font-black text-slate-900">{labelValue(item)}</div>
                    <div className="text-xs text-slate-500">{statusLabel(item.status)}</div>
                  </div>
                ))}
                {items.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-300 p-3 text-sm text-slate-500">No items yet.</p> : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ItemCards({ items, onEdit }: { items: GeneratedItem[]; onEdit: (item: GeneratedItem) => void }) {
  const removeItem = useAppStore((state) => state.removeItem);
  const setStatus = useAppStore((state) => state.setStatus);
  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-5 shadow-xl shadow-slate-200/70 backdrop-blur md:p-6">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-950">Saved {itemLabel}s</h2>
          <p className="mt-1 text-slate-500">Editable records generated around this app's domain fields.</p>
        </div>
        <CheckCircle2 className="h-6 w-6 text-emerald-500" />
      </div>
      {items.length === 0 ? (
        <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
          <Search className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 font-bold text-slate-700">No {itemLabel.toLowerCase()} entries yet.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <motion.article layout key={item.id} className="rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 gap-3">
                  <div className={"flex h-14 w-14 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br text-sm font-black text-white shadow-lg " + item.accent}>
                    {labelValue(item).slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-black text-slate-950">{labelValue(item)}</h3>
                    <span className={"mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-black " + statusClasses(item.status)}>{statusLabel(item.status)}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => onEdit(item)} className="rounded-full border border-slate-200 p-2 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600" aria-label="Edit item"><Edit3 className="h-4 w-4" /></button>
                  <button onClick={() => removeItem(item.id)} className="rounded-full border border-slate-200 p-2 text-slate-600 transition hover:bg-rose-50 hover:text-rose-600" aria-label="Delete item"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {fields.slice(1, 5).map((field) => (
                  <div key={field} className="text-sm text-slate-600"><span className="font-black text-slate-800">{field}:</span> {item.values[field] || "Not set"}</div>
                ))}
              </div>
              <p className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm leading-6 text-slate-600">{item.notes || "No notes yet."}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {(["planned", "attention", "complete"] as ItemStatus[]).map((status) => (
                  <button key={status} onClick={() => setStatus(item.id, status)} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50">{statusLabel(status)}</button>
                ))}
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </section>
  );
}

function ReferencePanel({ onPick }: { onPick: (option: ReferenceOption) => void }) {
  const [query, setQuery] = useState("");
  const filtered = referenceLibrary.filter((option) => (option.name + option.description + option.tag).toLowerCase().includes(query.toLowerCase()));
  if (!wantsLookup && referenceLibrary.length === 0) return null;

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-5 shadow-xl shadow-slate-200/70 backdrop-blur md:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-black text-slate-950">Reference library</h2>
          <p className="mt-1 text-slate-500">Searchable generated options for autocomplete, autofill, and app-specific context.</p>
        </div>
        <label className="relative block w-full max-w-sm">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search references" className="w-full rounded-full border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 font-semibold outline-none transition focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100" />
        </label>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(filtered.length ? filtered : referenceLibrary).map((option) => (
          <button key={option.id} onClick={() => onPick(option)} className="group rounded-[1.75rem] border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-slate-950">{option.name}</h3>
                <p className="mt-1 text-sm font-semibold text-indigo-500">{option.tag}</p>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-300 transition group-hover:translate-x-1 group-hover:text-indigo-500" />
            </div>
            <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-500">{option.description}</p>
          </button>
        ))}
      </div>
    </section>
  );
}

function StatusChart({ items }: { items: GeneratedItem[] }) {
  const data = ["planned", "attention", "complete"].map((status) => ({
    status: statusLabel(status as ItemStatus),
    count: items.filter((item) => item.status === status).length
  }));

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-5 shadow-xl shadow-slate-200/70 backdrop-blur md:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-black text-slate-950">Status rhythm</h2>
        <BellRing className="h-5 w-5 text-indigo-500" />
      </div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="status" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" fill="#6366f1" radius={[10, 10, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

export default function App() {
  const items = useAppStore((state) => state.items);
  const upsertItem = useAppStore((state) => state.upsertItem);
  const resetDemo = useAppStore((state) => state.resetDemo);
  const [editing, setEditing] = useState<GeneratedItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [assist, setAssist] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const completed = items.filter((item) => item.status === "complete").length;

  useEffect(() => saveStoredItems(items), [items]);

  const warningCount = useMemo(() => items.filter((item) => buildWarnings(item.values, items.filter((current) => current.id !== item.id)).length > 0).length, [items]);

  async function refreshAssist() {
    setIsLoading(true);
    setError("");
    try {
      const next = await loadLiveAssist("Suggest the next action for " + appName + " with " + items.length + " saved items.");
      setAssist(next);
    } catch (requestError) {
      console.error(requestError);
      setError("Live assist did not respond. Showing fallback guidance instead.");
      setAssist("Fallback assist: review the highest-priority saved " + itemLabel.toLowerCase() + " and update its status.");
    } finally {
      setIsLoading(false);
    }
  }

  function openNew(option?: ReferenceOption) {
    const values = blankValues();
    if (option) {
      fields.forEach((field, index) => {
        values[field] = index === 0 ? option.name : index === 1 ? option.tag : option.description;
      });
    }
    setEditing(option ? { id: makeId("draft"), status: "planned", accent: "from-violet-500 to-indigo-500", values, notes: option.description, createdAt: new Date().toISOString() } : null);
    setFormOpen(true);
  }

  return (
    <main className={"min-h-screen px-4 py-6 text-slate-900 md:px-8 " + palette.page}>
      <div className="mx-auto max-w-7xl space-y-6">
        <Hero onAdd={() => openNew()} onAssist={refreshAssist} isLoading={isLoading} />

        <div className="grid gap-4 md:grid-cols-4">
          <div className="rounded-[1.75rem] border border-slate-200 bg-white/85 p-4 shadow-sm backdrop-blur"><div className="text-3xl font-black">{items.length}</div><div className="text-sm font-bold text-slate-500">Saved {itemLabel}s</div></div>
          <div className="rounded-[1.75rem] border border-slate-200 bg-white/85 p-4 shadow-sm backdrop-blur"><div className="text-3xl font-black">{completed}</div><div className="text-sm font-bold text-slate-500">Complete</div></div>
          <div className="rounded-[1.75rem] border border-slate-200 bg-white/85 p-4 shadow-sm backdrop-blur"><div className="text-3xl font-black">{warningCount}</div><div className="text-sm font-bold text-slate-500">Warnings</div></div>
          <div className="rounded-[1.75rem] border border-slate-200 bg-white/85 p-4 shadow-sm backdrop-blur"><div className="text-3xl font-black">{integrations.length}</div><div className="text-sm font-bold text-slate-500">API hooks</div></div>
        </div>

        {(assist || error) ? (
          <div className="rounded-[2rem] border border-indigo-100 bg-white/85 p-5 shadow-sm backdrop-blur">
            {error ? <div className="mb-2 flex items-center gap-2 text-sm font-bold text-amber-700"><AlertTriangle className="h-4 w-4" /> {error}</div> : null}
            <p className="text-sm leading-6 text-slate-700">{assist}</p>
          </div>
        ) : null}

        {wantsSchedule ? <SchedulePanel items={items} /> : <WorkflowPanel />}

        <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
          <ItemCards items={items} onEdit={(item) => { setEditing(item); setFormOpen(true); }} />
          <div className="space-y-6">
            <StatusChart items={items} />
            <section className="rounded-[2rem] border border-slate-200 bg-white/85 p-5 shadow-xl shadow-slate-200/70 backdrop-blur">
              <h2 className="text-xl font-black text-slate-950">Integration readiness</h2>
              <div className="mt-4 space-y-3">
                {integrations.map((integration) => (
                  <div key={integration.name} className="rounded-2xl bg-slate-50 p-3 text-sm">
                    <div className="font-black text-slate-900">{integration.name}</div>
                    <code className="mt-1 block text-xs text-slate-500">{integration.envVar}</code>
                    <p className="mt-2 leading-5 text-slate-500">{integration.fallbackBehavior}</p>
                  </div>
                ))}
              </div>
              <button onClick={resetDemo} className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-50"><RefreshCcw className="h-4 w-4" /> Reset demo</button>
            </section>
          </div>
        </div>

        <ReferencePanel onPick={openNew} />
      </div>

      {formOpen ? <AppForm editing={editing && editing.id.startsWith("draft") ? null : editing} onClose={() => { setFormOpen(false); setEditing(null); }} /> : null}
    </main>
  );
}
`;
}

function packageJson(appName: string) {
  return JSON.stringify(
    {
      name: appName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "generated-vibeforge-app",
      version: "1.0.0",
      private: true,
      type: "module",
      scripts: {
        dev: "vite",
        build: "tsc -b && vite build",
        preview: "vite preview"
      },
      dependencies: {
        "@vitejs/plugin-react": "^4.3.4",
        axios: "^1.7.9",
        "framer-motion": "^12.0.0",
        "lucide-react": "^0.468.0",
        react: "^19.0.0",
        "react-dom": "^19.0.0",
        recharts: "^2.15.0",
        zustand: "^5.0.0"
      },
      devDependencies: {
        "@types/react": "^19.0.0",
        "@types/react-dom": "^19.0.0",
        autoprefixer: "^10.4.20",
        postcss: "^8.4.49",
        tailwindcss: "^3.4.17",
        typescript: "^5.7.2",
        vite: "^6.0.0"
      }
    },
    null,
    2
  );
}

function readmeTemplate(spec: ProductSpec, integrations: ApiIntegration[]) {
  const envRows = integrations.map((integration) => `- \`${integration.envVar}\`: ${integration.setupInstructions}`).join("\n");

  return `# ${safeIdentifier(spec.appName)}

${spec.oneLiner}

## Run locally

\`\`\`bash
npm install
cp .env.example .env
npm run dev
\`\`\`

## API setup

The app works without keys by using fallback demo data.

${envRows || "- No external API key is required for the first version."}

Sensitive server-side keys, especially OpenAI secret keys and Stripe secret keys, should be proxied through a backend before production.

## Deploy to Vercel

1. Push this folder to a Git repository.
2. Import the project in Vercel.
3. Add any needed environment variables from \`.env.example\`.
4. Deploy with the default Vite build command: \`npm run build\`.
`;
}

function envExample(integrations: ApiIntegration[]) {
  const defaults = [
    "VITE_OPENWEATHER_API_KEY=",
    "VITE_SPOONACULAR_API_KEY=",
    "VITE_MAPBOX_ACCESS_TOKEN=",
    "VITE_STRIPE_PUBLISHABLE_KEY=",
    "VITE_OPENAI_PROXY_URL="
  ];

  const selected = new Set(integrations.map((integration) => integration.envVar));
  return defaults.map((line) => (selected.has(line.replace("=", "")) ? `${line} # used by this app` : line)).join("\n");
}

export function fallbackGeneratedFiles(
  spec: ProductSpec,
  uiPlan: UiPlan,
  architecturePlan: ArchitecturePlan,
  integrations: ApiIntegration[],
  directive?: DeveloperDirective
): GeneratedFile[] {
  const appContent = appTemplate(spec, uiPlan, integrations, architecturePlan, directive);

  return ensureGeneratedProjectSupportFiles([
    { path: "package.json", content: packageJson(spec.appName) },
    { path: "README.md", content: readmeTemplate(spec, integrations) },
    { path: ".env.example", content: envExample(integrations) },
    {
      path: "index.html",
      content: `<div id="root"></div><script type="module" src="/src/main.tsx"></script>`
    },
    {
      path: "src/main.tsx",
      content: `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`
    },
    {
      path: "src/App.tsx",
      content: appContent
    },
    {
      path: "src/index.css",
      content: `@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  margin: 0;
  min-width: 320px;
}
`
    },
    {
      path: "tailwind.config.ts",
      content: `import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {}
  },
  plugins: []
} satisfies Config;
`
    },
    {
      path: "postcss.config.cjs",
      content: `module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {}
  }
};
`
    },
    {
      path: "vite.config.ts",
      content: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()]
});
`
    },
    {
      path: "tsconfig.json",
      content: `{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" }
  ]
}
`
    },
    {
      path: "tsconfig.app.json",
      content: `{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "allowJs": false,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx"
  },
  "include": ["src"]
}
`
    },
    {
      path: "tsconfig.node.json",
      content: `{
  "compilerOptions": {
    "composite": true,
    "skipLibCheck": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "allowSyntheticDefaultImports": true
  },
  "include": ["vite.config.ts"]
}
`
    }
  ]);
}

function hasRequiredFiles(files: GeneratedFile[]) {
  const required = ["package.json", "README.md", ".env.example", "src/App.tsx", "src/main.tsx", "src/index.css", "tailwind.config.ts", "vite.config.ts"];
  const paths = new Set(files.map((file) => file.path));
  return required.every((path) => paths.has(path));
}

function appCodeFrom(files: GeneratedFile[]) {
  return files.find((file) => file.path === "src/App.tsx")?.content ?? "";
}

function directiveFailureReasons(app: string, directive?: DeveloperDirective) {
  const missing = missingDirectiveEvidence(app, directive);
  const reasons = missing.map((label) => `Missing implementation evidence for ${label}.`);

  if (
    directive?.mode === "revision" &&
    directiveRequirementLabels(directive).length > 0 &&
    codeSimilarity(directive.previousAppCode, app) > 0.92
  ) {
    reasons.push("Generated code is too similar to the previous version for the requested revision.");
  }

  return reasons;
}

export async function runDeveloperAgent(
  spec: ProductSpec,
  uiPlan: UiPlan,
  architecturePlan: ArchitecturePlan,
  integrations: ApiIntegration[],
  directive?: DeveloperDirective
): Promise<GeneratedFile[]> {
  const fallback = {
    files: fallbackGeneratedFiles(spec, uiPlan, architecturePlan, integrations, directive)
  };
  const result = await callOpenAIJSON<{ files: GeneratedFile[] }>(
    developerPrompt,
    {
      spec,
      uiPlan,
      architecturePlan,
      integrations,
      directive,
      implementationContract: {
        mode: directive?.mode ?? "initial",
        hardRequirements: directiveRequirementLabels(directive),
        revisionRequest: directive?.request ?? "",
        previousAppExcerpt: directive?.previousAppCode?.slice(0, 14000) ?? "",
        instruction:
          "Build the app from the current spec and request. For revision mode, preserve existing features but make concrete code/UI/data-model changes requested by the user. Do not return a minimally renamed or visually identical app."
      },
      requiredShape: "Return a files array with full file contents for a runnable Vite React TypeScript app."
    },
    fallback
  );

  if (!Array.isArray(result.files) || !hasRequiredFiles(result.files)) {
    return ensureGeneratedProjectSupportFiles(fallback.files);
  }

  const app = appCodeFrom(result.files);
  const failureReasons = directiveFailureReasons(app, directive);

  if (failureReasons.length > 0) {
    const retry = await callOpenAIJSON<{ files: GeneratedFile[] }>(
      developerPrompt,
      {
        spec,
        uiPlan,
        architecturePlan,
        integrations,
        directive,
        failedAttemptReasons: failureReasons,
        implementationContract: {
          mode: directive?.mode ?? "initial",
          hardRequirements: directiveRequirementLabels(directive),
          revisionRequest: directive?.request ?? "",
          previousAppExcerpt: directive?.previousAppCode?.slice(0, 14000) ?? "",
          instruction:
            "Regenerate the full Vite app. The previous attempt failed validation. Produce materially different UI/components/state/API behavior where requested, and include explicit implementation evidence for every hard requirement."
        },
        requiredShape: "Return a files array with full file contents for a runnable Vite React TypeScript app."
      },
      result
    );

    if (Array.isArray(retry.files) && hasRequiredFiles(retry.files)) {
      return ensureGeneratedProjectSupportFiles(retry.files);
    }
  }

  return ensureGeneratedProjectSupportFiles(result.files);
}
