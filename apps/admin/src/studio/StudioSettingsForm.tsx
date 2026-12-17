import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import type { StudioConfig, StudioSettings } from "./studio-types";

type Props = {
  settings: StudioSettings;
  onChange: (next: StudioSettings) => void;
  config?: StudioConfig;
  disabled?: boolean;
};

const field = "grid gap-1 text-sm";
const select = "rounded-md border bg-background px-3 py-2";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-3 rounded-lg border p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}
function Check({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />{" "}
      {label}
    </label>
  );
}
function Colour({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className={field}>
      {label}
      <input
        type="color"
        value={value}
        disabled={disabled}
        className="h-9 w-16 rounded border bg-background"
        onChange={(e) => onChange(e.currentTarget.value.toUpperCase())}
      />
    </label>
  );
}

export function StudioSettingsForm({ settings: s, onChange, config, disabled }: Props) {
  const set = <K extends keyof StudioSettings>(key: K, value: Partial<StudioSettings[K]>) =>
    onChange({ ...s, [key]: { ...s[key], ...value } });
  const voices = config?.voices ?? [{ id: s.narration.voice, label: s.narration.voice }];
  return (
    <div className="grid gap-4">
      <Section title="Logo">
        <Check
          label="Show logo"
          checked={s.logo.enabled}
          disabled={disabled}
          onChange={(enabled) => set("logo", { enabled })}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={field}>
            Position
            <select
              className={select}
              value={s.logo.position}
              disabled={disabled}
              onChange={(e) =>
                set("logo", {
                  position: e.currentTarget.value as StudioSettings["logo"]["position"],
                })
              }
            >
              <option value="tl">Top left</option>
              <option value="tr">Top right</option>
              <option value="bl">Bottom left</option>
              <option value="br">Bottom right</option>
            </select>
          </label>
          <label className={field}>
            Size (% of width)
            <Input
              type="number"
              min={2}
              max={40}
              value={s.logo.sizePct}
              disabled={disabled}
              onChange={(e) => set("logo", { sizePct: Number(e.currentTarget.value) })}
            />
          </label>
          <label className={field}>
            Opacity (0 to 1)
            <Input
              type="number"
              min={0}
              max={1}
              step={0.1}
              value={s.logo.opacity}
              disabled={disabled}
              onChange={(e) => set("logo", { opacity: Number(e.currentTarget.value) })}
            />
          </label>
        </div>
      </Section>
      <Section title="Heading bar">
        <Check
          label="Show heading bar"
          checked={s.heading.enabled}
          disabled={disabled}
          onChange={(enabled) => set("heading", { enabled })}
        />
        <label className={field}>
          Heading text
          <Input
            value={s.heading.text}
            maxLength={80}
            disabled={disabled}
            onChange={(e) => set("heading", { text: e.currentTarget.value })}
          />
        </label>
        <div className="flex gap-4">
          <Colour
            label="Background"
            value={s.heading.style.bg}
            disabled={disabled}
            onChange={(bg) => set("heading", { style: { ...s.heading.style, bg } })}
          />
          <Colour
            label="Text"
            value={s.heading.style.fg}
            disabled={disabled}
            onChange={(fg) => set("heading", { style: { ...s.heading.style, fg } })}
          />
        </div>
      </Section>
      <Section title="Title card">
        <Check
          label="Show title card"
          checked={s.title.enabled}
          disabled={disabled}
          onChange={(enabled) => set("title", { enabled })}
        />
        <label className={field}>
          Title text
          <Input
            value={s.title.text}
            maxLength={160}
            disabled={disabled}
            onChange={(e) => set("title", { text: e.currentTarget.value })}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>
            Duration (seconds)
            <Input
              type="number"
              min={0.5}
              max={15}
              step={0.5}
              value={s.title.durationSec}
              disabled={disabled}
              onChange={(e) => set("title", { durationSec: Number(e.currentTarget.value) })}
            />
          </label>
          <label className={field}>
            Animation
            <select
              className={select}
              value={s.title.animation}
              disabled={disabled}
              onChange={(e) =>
                set("title", {
                  animation: e.currentTarget.value as StudioSettings["title"]["animation"],
                })
              }
            >
              <option value="none">None</option>
              <option value="fade">Fade</option>
              <option value="slide">Slide</option>
            </select>
          </label>
        </div>
      </Section>
      <Section title="Captions">
        <Check
          label="Burn in word-by-word captions"
          checked={s.captions.enabled}
          disabled={disabled}
          onChange={(enabled) => set("captions", { enabled })}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={field}>
            Size (px)
            <Input
              type="number"
              min={16}
              max={160}
              value={s.captions.sizePx}
              disabled={disabled}
              onChange={(e) => set("captions", { sizePx: Number(e.currentTarget.value) })}
            />
          </label>
          <label className={field}>
            Words per group
            <Input
              type="number"
              min={2}
              max={12}
              value={s.captions.maxWordsPerGroup}
              disabled={disabled}
              onChange={(e) => set("captions", { maxWordsPerGroup: Number(e.currentTarget.value) })}
            />
          </label>
          <label className={field}>
            Position
            <select
              className={select}
              value={s.captions.position}
              disabled={disabled}
              onChange={(e) =>
                set("captions", { position: e.currentTarget.value as "bottom" | "middle" })
              }
            >
              <option value="bottom">Bottom</option>
              <option value="middle">Middle</option>
            </select>
          </label>
        </div>
        <div className="flex gap-4">
          <Colour
            label="Active word"
            value={s.captions.activeColor}
            disabled={disabled}
            onChange={(activeColor) => set("captions", { activeColor })}
          />
          <Colour
            label="Other words"
            value={s.captions.inactiveColor}
            disabled={disabled}
            onChange={(inactiveColor) => set("captions", { inactiveColor })}
          />
        </div>
      </Section>
      <Section title="Narration (English)">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>
            Voice
            <select
              className={select}
              value={s.narration.voice}
              disabled={disabled}
              onChange={(e) => set("narration", { voice: e.currentTarget.value })}
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            Speed
            <Input
              type="number"
              min={0.7}
              max={1.3}
              step={0.01}
              value={s.narration.audioSpeed}
              disabled={disabled}
              onChange={(e) => set("narration", { audioSpeed: Number(e.currentTarget.value) })}
            />
          </label>
        </div>
      </Section>
      <Section title="Transitions and background">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={field}>
            Between items
            <select
              className={select}
              value={s.transitions.type}
              disabled={disabled}
              onChange={(e) =>
                set("transitions", { type: e.currentTarget.value as "cut" | "fade" })
              }
            >
              <option value="cut">Cut</option>
              <option value="fade">Fade</option>
            </select>
          </label>
          <label className={field}>
            Background
            <select
              className={select}
              value={s.background.mode}
              disabled={disabled}
              onChange={(e) =>
                set("background", { mode: e.currentTarget.value as "blur-fill" | "solid" })
              }
            >
              <option value="blur-fill">Blurred picture</option>
              <option value="solid">Solid colour</option>
            </select>
          </label>
          <Colour
            label="Solid colour"
            value={s.background.color}
            disabled={disabled}
            onChange={(color) => set("background", { color })}
          />
        </div>
      </Section>
    </div>
  );
}
