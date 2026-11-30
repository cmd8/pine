import { BotIcon, ChevronDownIcon, FolderIcon, GitBranchIcon, type LucideIcon, MessageSquareIcon, ZapIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { HoverTooltip } from "@/components/hover-tooltip";
import { type Lens, LENS_ABOUT, LENS_LABEL, LENSES } from "../lenses.ts";

const LENS_ICON: Record<Lens, LucideIcon> = { all: MessageSquareIcon, projects: FolderIcon, worktrees: GitBranchIcon, agents: BotIcon, automations: ZapIcon };

const EVERY = "";

const ACTIVE = "bg-sidebar-accent text-sidebar-accent-foreground";

const PRESSED = "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-pressed:bg-sidebar-accent aria-pressed:text-sidebar-accent-foreground";

export function LensBar({ lens, onChange }: { lens: Lens; onChange: (lens: Lens) => void }) {
	const picked = (value: string) => {
		const next = LENSES.find((l) => l === value);
		if (next) onChange(next);
	};
	return (
		<Tabs data-slot="lens-bar" data-lens={lens} value={lens} onValueChange={picked} className="min-w-0 [-webkit-app-region:no-drag]">
			<TabsList aria-label="What the side bar lists" className="w-full">
				{LENSES.map((l) => {
					const Icon = LENS_ICON[l];
					const on = l === lens;
					return (
						<HoverTooltip key={l}>
							<TooltipTrigger render={<TabsTrigger value={l} data-lens={l} aria-label={LENS_LABEL[l]} className={on ? "min-w-0 flex-none" : undefined} />}>
								<Icon data-icon={on ? "inline-start" : undefined} />
								{on ? <span className="truncate">{LENS_LABEL[l]}</span> : null}
							</TooltipTrigger>
							<TooltipContent>{`${LENS_LABEL[l]}: ${LENS_ABOUT[l]}`}</TooltipContent>
						</HoverTooltip>
					);
				})}
			</TabsList>
		</Tabs>
	);
}

export interface LensScope {
	every: string;
	label: string;
	value?: string;
	options: Array<{ value: string; label: string }>;
	onChange: (value: string | undefined) => void;
}

export interface LensChip {
	id: string;
	label: string;
}

export function LensChips({ scope, chips, pressed, multiple = true, onChange }: { scope?: LensScope; chips: LensChip[]; pressed: string[]; multiple?: boolean; onChange: (pressed: string[]) => void }) {
	const chosen = scope?.options.find((o) => o.value === scope.value);
	return (
		<div data-slot="lens-chips" className="flex flex-wrap gap-1 [-webkit-app-region:no-drag]">
			{scope ? (
				<DropdownMenu>
					<DropdownMenuTrigger render={<Button variant="outline" size="sm" data-slot="lens-scope" data-value={scope.value} aria-label={scope.label} className={cn("max-w-full rounded-full", chosen && ACTIVE)} />}>
						<span className="truncate">{chosen?.label ?? scope.every}</span>
						<ChevronDownIcon data-icon="inline-end" />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" className="w-fit min-w-40">
						<DropdownMenuGroup>
							<DropdownMenuRadioGroup value={scope.value ?? EVERY} onValueChange={(value: string) => scope.onChange(value === EVERY ? undefined : value)}>
								<DropdownMenuRadioItem value={EVERY} closeOnClick data-scope-option="">{scope.every}</DropdownMenuRadioItem>
								{scope.options.map((o) => <DropdownMenuRadioItem key={o.value} value={o.value} closeOnClick data-scope-option={o.value}>{o.label}</DropdownMenuRadioItem>)}
							</DropdownMenuRadioGroup>
						</DropdownMenuGroup>
					</DropdownMenuContent>
				</DropdownMenu>
			) : null}
			{chips.length ? (
				<ToggleGroup aria-label="Filters" variant="outline" size="sm" spacing={1} multiple={multiple} value={pressed} onValueChange={(values: string[]) => (multiple || values.length ? onChange(values) : undefined)} className="contents">
					{chips.map((c) => <ToggleGroupItem key={c.id} value={c.id} data-chip={c.id} className={cn("rounded-full", PRESSED)}>{c.label}</ToggleGroupItem>)}
				</ToggleGroup>
			) : null}
		</div>
	);
}
