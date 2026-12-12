"use client";

import { HINT } from "@/components/panelUi";
import { FIELDS } from "@/lib/fields";
import { FONTS, LINE_SPACINGS, MARGINS, PAPERS, SIZES } from "@/lib/design/options";
import { DEFAULT_DESIGN } from "@/lib/documents/defaults";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import { LICENSES, saveSettings, type License } from "@/lib/settings";
import { useSettings } from "@/lib/settings/useSettings";
import { setEditorPrefs, useEditorPrefs, type EditorPrefs } from "@/lib/editorPrefs";
import { ChoiceRow, SelectRow, Section, Switch, SwitchRow, Row } from "./ui";

// \writing: what a new paper starts with, the license papers go out under, and how the editor looks.
const DESIGN_ROWS: { key: keyof DesignSettings; label: string; options: { value: string; label: string }[] }[] = [
  { key: "fontFamily", label: "font", options: FONTS },
  { key: "fontSize", label: "type size", options: SIZES },
  { key: "lineSpacing", label: "line spacing", options: LINE_SPACINGS },
  { key: "pageMargin", label: "margins", options: MARGINS },
  { key: "paperSize", label: "paper", options: PAPERS },
];

// The optional editor tabs (kept in this browser).
const EXTRA_TABS: { key: keyof EditorPrefs; name: string; what: string }[] = [
  { key: "chemistry", name: "\\chemistry tab", what: "reactions with mhchem and molecules with chemfig." },
  { key: "physics", name: "\\physics tab", what: "free-body diagrams and circuits." },
];

export function WritingSection() {
  const { settings, status } = useSettings();
  const off = status !== "ready";
  const prefs = useEditorPrefs();
  const design = { ...DEFAULT_DESIGN, ...settings.defaultDesign };
  return (
    <Section id="writing" cmd="\writing" note="new papers and the editor">
      {DESIGN_ROWS.map((row, i) => (
        <SelectRow
          key={row.key}
          label={`default ${row.label}`}
          hint={i === 0 ? "new papers start with this design. \\design changes it per paper." : undefined}
          value={String(design[row.key])}
          options={row.options}
          disabled={off}
          onSave={(v) => saveSettings({ defaultDesign: { ...settings.defaultDesign, [row.key]: v } })}
        />
      ))}
      <SelectRow
        label="default field"
        value={settings.defaultField}
        options={[{ value: "", label: "none" }, ...FIELDS.map((f) => ({ value: f, label: f.toLowerCase() }))]}
        disabled={off}
        onSave={(v) => saveSettings({ defaultField: v })}
      />
      <ChoiceRow
        label="license"
        hint="shown on each paper you publish from now on."
        value={settings.defaultLicense}
        options={LICENSES.map((l) => ({ value: l.value, label: l.label.toLowerCase() }))}
        disabled={off}
        onSave={(v: License) => saveSettings({ defaultLicense: v })}
      />
      <SelectRow
        label="editor text size"
        value={String(settings.editorFontSize)}
        options={[11, 12, 13, 14, 15, 16, 18, 20].map((n) => ({ value: String(n), label: `${n} px` }))}
        disabled={off}
        onSave={(v) => saveSettings({ editorFontSize: Number(v) })}
      />
      <SwitchRow label="wrap long lines" hint="off: long lines scroll sideways." on={settings.editorWrap} disabled={off} onSave={(on) => saveSettings({ editorWrap: on })} />
      {EXTRA_TABS.map((t) => (
        <Row key={t.key} label={t.name} hint={t.what}>
          <Switch on={prefs[t.key]} label={t.name} onChange={(on) => setEditorPrefs({ [t.key]: on })} />
        </Row>
      ))}
      {status === "signed-out" && <p className={`pt-2 ${HINT}`}>% sign in to keep these; the editor tabs are saved in this browser.</p>}
    </Section>
  );
}
