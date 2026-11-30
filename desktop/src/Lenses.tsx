import { BotIcon, ClockIcon, FolderClosedIcon, FolderIcon, FolderOpenIcon, GitBranchIcon, type LucideIcon, MailIcon, PlusIcon, RadarIcon, RssIcon, SendIcon, WaypointsIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Listbox } from "@ui-sdk/react/listbox";
import { cn } from "cn";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { SidebarGroup, SidebarGroupAction, SidebarGroupLabel, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { HoverTooltip } from "@/components/hover-tooltip";
import { LensChips, type LensScope } from "@/components/lens-bar";
import { StatusMark } from "@/components/status-mark";
import { api, type SourceInfo } from "./api.ts";
import { AgentConversations, ConversationRow, INDENT } from "./App.tsx";
import { DAY_LABEL, type Entry, entryKey, type Project, projects, type Target, timeline, woken, WORKTREE_STATE_LABEL, WORKTREE_STATES, type WorktreeGroup, worktreeGroups, type WorktreeState, worktreeState } from "./lenses.ts";
import { LISTBOX, onPick } from "./lists.tsx";
import { store, useModel } from "./model.ts";
import { ago, baseName, oneLine, plural, tilde, until } from "./text.ts";
import { goTo, LISTS, openThing, routeSaid, subscriber, whenShort } from "./things.ts";
import { useLoad } from "./use-load.ts";

function LensHead({ label, about, children }: { label: string; about: string; children: ReactNode }) {
	return (
		<>
			<SidebarGroupLabel>{label}</SidebarGroupLabel>
			<DropdownMenu>
				<HoverTooltip>
					<TooltipTrigger render={<DropdownMenuTrigger render={<SidebarGroupAction data-slot="lens-actions" className="[-webkit-app-region:no-drag] aria-expanded:bg-sidebar-accent" aria-label={about} />} />}><PlusIcon /></TooltipTrigger>
					<TooltipContent>{about}</TooltipContent>
				</HoverTooltip>
				<DropdownMenuContent align="end" className="w-fit min-w-56">
					<DropdownMenuGroup>{children}</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
		</>
	);
}

function lensEntries(): Entry[] {
	const s = store;
	return s.agents.flatMap((a) => {
		const said = (s.conversations.get(a.id) ?? []).filter((c) => c.tasks > 0);
		const unsaid = s.tabs.flatMap((t) => (t.kind === "chat" && t.agent === a.id && !said.some((c) => c.session === t.session) ? [{ session: t.session, tasks: 0, last: Date.now(), pinned: s.pins.has(t.key), open: true }] : []));
		return [...said, ...unsaid].map((c) => ({ agent: a.id, c }));
	});
}

function EntryRows({ label, entries, inset = 0 }: { label: string; entries: Entry[]; inset?: number }) {
	const s = store;
	const front = s.active?.kind === "chat" ? `${s.active.agent}:${s.active.session}` : null;
	const open = onPick((key) => {
		const at = key.indexOf(":");
		void s.openTab(key.slice(0, at), key.slice(at + 1));
	});
	return (
		<Listbox aria-label={label} className="outline-none" {...LISTBOX} value={front} onValueChange={open} render={<SidebarMenu />}>
			{entries.map((e) => <ConversationRow key={entryKey(e)} agent={e.agent} c={e.c} inset={inset} across />)}
		</Listbox>
	);
}

function LensSection({ name, label, count, children }: { name: string; label: string; count?: number; children: ReactNode }) {
	return (
		<SidebarGroup className="gap-1" data-slot="lens-section" data-section={name}>
			<SidebarGroupLabel>
				<span className="min-w-0 flex-1 truncate">{label}</span>
				{count === undefined ? null : <span className="tabular-nums">{count}</span>}
			</SidebarGroupLabel>
			{children}
		</SidebarGroup>
	);
}

function LensEmpty({ title, children }: { title: string; children: ReactNode }) {
	return (
		<Empty data-slot="lens-empty">
			<EmptyHeader>
				<EmptyTitle>{title}</EmptyTitle>
				<EmptyDescription>{children}</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}

function AllLens({ entries }: { entries: Entry[] }) {
	const s = store;
	const chips = s.lensChips;
	const byState = chips.has("unread") || chips.has("working");
	const shown = entries.filter((e) => {
		if (s.lensAgent && e.agent !== s.lensAgent) return false;
		if (chips.has("pinned") && !e.c.pinned) return false;
		if (!byState) return true;
		const standing = s.standing(e.agent, [e.c.session]);
		return standing === "working" ? chips.has("working") : standing !== undefined && chips.has("unread");
	});
	const { pinned, days } = timeline(shown, Date.now());
	const agent = s.lensAgent;
	const converse = async () => {
		const picked = await s.whichAgent("New conversation with", agent);
		if (picked) await s.newConversation(picked);
	};
	return (
		<>
			<SidebarGroup className="pb-0" data-slot="lens-head">
				<LensHead label="Conversations" about={agent ? `Conversations: new with ${agent}` : "Conversations: new with an agent you pick"}>
					<DropdownMenuItem data-lens-action="conversation" onClick={() => void converse()}><PlusIcon />{agent ? `New conversation with ${agent}` : "New conversation…"}</DropdownMenuItem>
				</LensHead>
			</SidebarGroup>
			{shown.length ? null : <LensEmpty title="No conversations">{entries.length ? "None matches the filters above." : "What you say to an agent shows here, the newest first."}</LensEmpty>}
			{pinned.length ? <LensSection name="pinned" label="Pinned"><EntryRows label="Pinned conversations" entries={pinned} /></LensSection> : null}
			{days.map(({ day, entries: rows }) => <LensSection key={day} name={day} label={DAY_LABEL[day]}><EntryRows label={`Conversations, ${DAY_LABEL[day].toLowerCase()}`} entries={rows} /></LensSection>)}
		</>
	);
}

function WorktreeLine({ group, inset = 0, state }: { group: WorktreeGroup; inset?: number; state?: WorktreeState }) {
	const s = store;
	const info = s.worktrees.get(group.path);
	const holder = group.entries[0];
	const stand = info ? (info.gone ? "its folder is gone" : `${plural(info.ahead, "commit")} ahead of ${info.base}${info.behind ? `, ${info.behind} behind` : ""}${info.dirty ? `, ${plural(info.dirty, "file")} not committed` : ""}`) : `made from ${group.base}`;
	const badge = state === "stale" ? ago(group.last).replace(" ago", "") : info?.gone ? "gone" : info?.dirty ? "dirty" : info?.ahead ? `+${info.ahead}` : undefined;
	return (
		<SidebarMenu>
			<SidebarMenuItem data-slot="worktree-line" data-worktree={group.branch} data-state={state} className="[-webkit-app-region:no-drag]">
				<SidebarMenuButton className={cn(INDENT[Math.min(inset, INDENT.length - 1)], badge && "pr-16")} title={`${group.branch} in ${tilde(group.repo)}: ${stand}. Merge, update or discard it`} onClick={() => void s.openWorktree(holder.agent, holder.c.session)}>
					<GitBranchIcon className="text-faint" />
					<code className="min-w-0 flex-1 truncate">{group.branch}</code>
				</SidebarMenuButton>
				{badge ? <SidebarMenuBadge>{badge}</SidebarMenuBadge> : null}
			</SidebarMenuItem>
		</SidebarMenu>
	);
}

const WORKSPACES_OPEN = "project-open:workspaces";

function ProjectGroup({ project }: { project: Project }) {
	const s = store;
	const key = project.folder ? `project:${project.folder}` : WORKSPACES_OPEN;
	const open = project.folder ? !s.folded.has(key) : s.folded.has(key);
	const name = project.folder ? baseName(project.folder) : "Agent workspaces";
	const within = project.folder ? tilde(project.folder).slice(0, -name.length).replace(/\/+$/, "") : "";
	const Icon = !project.folder ? BotIcon : open ? FolderOpenIcon : FolderClosedIcon;
	return (
		<div data-slot="project" data-folder={project.folder ?? ""} data-state={open ? "open" : "closed"} className="flex flex-col gap-1">
			<Collapsible open={open} onOpenChange={() => s.toggleFold(key)}>
				<SidebarMenu>
					<SidebarMenuItem className="[-webkit-app-region:no-drag]">
						<CollapsibleTrigger render={<SidebarMenuButton className="pr-8" title={project.folder ? `${project.folder}: ${plural(project.count, "conversation")}` : `${plural(project.count, "conversation")} in no folder: each works in its agent's workspace`} />}>
							<Icon className="text-faint" />
							<span data-slot="project-name" className="truncate">{name}</span>
							<span className="min-w-0 flex-1 truncate text-muted-foreground">{within}</span>
						</CollapsibleTrigger>
						<SidebarMenuBadge>{project.count}</SidebarMenuBadge>
					</SidebarMenuItem>
				</SidebarMenu>
				<CollapsibleContent>
					<div className="flex flex-col gap-1">
						{project.entries.length ? <EntryRows label={`Conversations in ${name}`} entries={project.entries} inset={1} /> : null}
						{project.worktrees.map((w) => (
							<div key={w.path} className="flex flex-col gap-1">
								<WorktreeLine group={w} inset={1} />
								<EntryRows label={`Conversations in the worktree ${w.branch}`} entries={w.entries} inset={2} />
							</div>
						))}
					</div>
				</CollapsibleContent>
			</Collapsible>
		</div>
	);
}

function ProjectsLens({ entries }: { entries: Entry[] }) {
	const s = store;
	const shown = entries.filter((e) => (!s.lensAgent || e.agent === s.lensAgent) && (!s.lensChips.has("worktree") || e.c.worktree));
	const agent = s.lensAgent;
	const pickFolder = async () => {
		const dir = await s.chooseFolder(agent ? `Choose a folder for a conversation with ${agent}` : "Choose a folder for a conversation");
		if (dir) await s.openFolder(dir, agent);
	};
	return (
		<SidebarGroup className="gap-1" data-slot="lens-projects">
			<LensHead label="Projects" about={agent ? `Projects: open a folder with ${agent}` : "Projects: open a folder"}>
				<DropdownMenuItem data-lens-action="folder" onClick={() => void pickFolder()}><FolderIcon />{agent ? `Open a folder with ${agent}…` : "Open a folder…"}</DropdownMenuItem>
			</LensHead>
			{shown.length ? projects(shown).map((p) => <ProjectGroup key={p.folder ?? ""} project={p} />) : <LensEmpty title="No projects">{entries.length ? "No conversation matches the filters above." : "Open a folder with an agent, and its conversations show here by folder."}</LensEmpty>}
		</SidebarGroup>
	);
}

function WorktreesLens({ entries }: { entries: Entry[] }) {
	const s = store;
	const chips = s.lensChips;
	const now = Date.now();
	const all = worktreeGroups(entries);
	const stated = all
		.filter((group) => !s.lensRepo || group.repo === s.lensRepo)
		.map((group) => ({ group, info: s.worktrees.get(group.path), state: worktreeState(group, s.worktrees.get(group.path), group.entries.some((e) => s.isBusy(e.agent, e.c.session)), now) }))
		.filter(({ info, state }) => !(chips.has("dirty") || chips.has("ahead") || chips.has("stale")) || (chips.has("dirty") && Boolean(info?.dirty)) || (chips.has("ahead") && Boolean(info?.ahead)) || (chips.has("stale") && state === "stale"));
	const repo = s.lensRepo;
	const inWorktree = async () => {
		const dir = repo ?? (await s.chooseFolder("Choose a repository for a new conversation in a worktree"));
		if (dir) await s.openFolder(dir, undefined, true);
	};
	return (
		<>
			<SidebarGroup className="pb-0" data-slot="lens-head">
				<LensHead label="Worktrees" about={repo ? `Worktrees: a new conversation in one of ${tilde(repo)}` : "Worktrees: a new conversation in one"}>
					<DropdownMenuItem data-lens-action="worktree" onClick={() => void inWorktree()}><GitBranchIcon />{repo ? `New conversation in a worktree of ${tilde(repo)}` : "New conversation in a worktree…"}</DropdownMenuItem>
				</LensHead>
			</SidebarGroup>
			{stated.length ? null : <LensEmpty title="No worktrees">{all.length ? "None matches the filters above." : "Start a conversation in a worktree, and it shows here with where it stands."}</LensEmpty>}
			{WORKTREE_STATES.map((state) => {
				const rows = stated.filter((x) => x.state === state);
				return rows.length ? (
					<LensSection key={state} name={state} label={WORKTREE_STATE_LABEL[state]} count={rows.length}>
						{rows.map(({ group }) => (
							<div key={group.path} className="flex flex-col gap-1">
								<WorktreeLine group={group} state={state} />
								<EntryRows label={`Conversations in the worktree ${group.branch}`} entries={group.entries} inset={1} />
							</div>
						))}
					</LensSection>
				) : null;
			})}
		</>
	);
}

const SOURCE_ICON: Record<string, LucideIcon> = { telegram: SendIcon, slack: SendIcon, matrix: SendIcon, discord: SendIcon, zulip: SendIcon, mail: MailIcon, smtp: MailIcon, feed: RssIcon, folder: FolderIcon, ftp: FolderIcon };

const AUTOMATION_KINDS = ["sources", "schedules", "routes"];

const WOKEN_SHOWN = 5;

function AutomationRow({ kind, name, icon: Icon, to, about, trail, failed, onOpen }: { kind: string; name: string; icon: LucideIcon; to?: string; about: string; trail?: string; failed?: boolean; onOpen: () => void }) {
	return (
		<SidebarMenuItem data-automation={kind} data-name={name} className="[-webkit-app-region:no-drag]">
			<SidebarMenuButton className={cn((trail || failed) && "pr-16")} title={about} onClick={onOpen}>
				<Icon className="text-faint" />
				<span className="truncate">{name}</span>
				<span className="min-w-0 flex-1 truncate text-muted-foreground">{to ? `→ ${to}` : null}</span>
			</SidebarMenuButton>
			{failed ? <SidebarMenuBadge><StatusMark standing="failed" /></SidebarMenuBadge> : trail ? <SidebarMenuBadge>{trail}</SidebarMenuBadge> : null}
		</SidebarMenuItem>
	);
}

function AutomationsLens({ entries }: { entries: Entry[] }) {
	const s = store;
	useModel(LISTS);
	const sources = useLoad(() => api.sources(), [LISTS.v, s.service.host]);
	const schedules = useLoad(() => api.schedules(), [LISTS.v, s.service.host]);
	const routes = useLoad(() => api.routes(), [LISTS.v, s.service.host]);
	const kind = AUTOMATION_KINDS.find((k) => s.lensChips.has(k));
	const shows = (k: string) => !kind || kind === k;
	if (!sources.data && !schedules.data && !routes.data && (sources.loading || schedules.loading || routes.loading)) return <SidebarGroup className="gap-1"><AgentConversations skeleton /></SidebarGroup>;
	const heard = sources.data ?? [];
	const timed = schedules.data ?? [];
	const ruled = routes.data ?? [];
	const targets: Target[] = [
		...heard.flatMap((x) => x.subscribers.filter((who) => who !== "all agents").map(subscriber)),
		...timed.flatMap((x) => (x.scope === "global" ? s.agents.map((a) => ({ agent: a.id, session: "main" })) : [{ agent: x.scope, session: x.session ?? "main" }])),
		...ruled.flatMap((r) => (r.agent ? [{ agent: r.agent, session: r.session ?? "main" }] : [])),
	];
	const woke = kind ? [] : woken(targets, entries).slice(0, WOKEN_SHOWN);
	const openSource = (x: SourceInfo) => {
		const find = `[data-find="source:${x.scope}:${x.name}"]`;
		goTo(x.scope === "global" || !s.agent(x.scope) ? { section: "events", find } : { section: "agents", agent: x.scope, find });
	};
	const nothing = !heard.length && !timed.length && !ruled.length;
	return (
		<>
			<SidebarGroup className="pb-0" data-slot="lens-head">
				<LensHead label="Automations" about="Automations: new source, schedule, route">
					<DropdownMenuItem data-lens-action="source" onClick={() => openThing({ kind: "source" })}><RadarIcon />New source…</DropdownMenuItem>
					<DropdownMenuItem data-lens-action="schedule" onClick={() => openThing({ kind: "schedule" })}><ClockIcon />New schedule…</DropdownMenuItem>
					<DropdownMenuItem data-lens-action="route" onClick={() => openThing({ kind: "route" })}><WaypointsIcon />New route…</DropdownMenuItem>
				</LensHead>
			</SidebarGroup>
			{nothing ? <LensEmpty title="Nothing runs by itself">Add one above, or ask an agent to watch something or to do something at a time: “watch ~/Scans”, “every morning at 7, read my mail”.</LensEmpty> : null}
			{shows("sources") && heard.length ? (
				<LensSection name="sources" label="Sources" count={heard.length}>
					<SidebarMenu>
						{heard.map((x) => <AutomationRow key={`${x.scope}:${x.name}`} kind="source" name={x.name} icon={SOURCE_ICON[x.type] ?? RadarIcon} to={x.subscribers.map((who) => (who === "all agents" ? who : subscriber(who).agent)).filter((who, i, list) => list.indexOf(who) === i).join(", ")} about={`${x.name} (${x.type})${x.description ? `: ${x.description}` : ""}${x.error ? `. ${x.error}` : x.last ? `. Last reported ${ago(x.last.ts)}` : ". Nothing reported yet"}`} trail={x.last ? ago(x.last.ts).replace(" ago", "") : undefined} failed={Boolean(x.error)} onOpen={() => openSource(x)} />)}
					</SidebarMenu>
				</LensSection>
			) : null}
			{shows("schedules") && timed.length ? (
				<LensSection name="schedules" label="Schedules" count={timed.length}>
					<SidebarMenu>
						{timed.map((x) => <AutomationRow key={`${x.scope}:${x.name}`} kind="schedule" name={x.name} icon={ClockIcon} to={x.scope === "global" ? "all agents" : x.scope} about={`${x.name}: ${whenShort(x)}${x.task ? ` · ${oneLine(x.task)}` : ""}`} trail={x.next ? until(x.next) : undefined} onOpen={() => openThing({ kind: "schedule", schedule: x })} />)}
					</SidebarMenu>
				</LensSection>
			) : null}
			{shows("routes") && ruled.length ? (
				<LensSection name="routes" label="Routes" count={ruled.length}>
					<SidebarMenu>
						{ruled.map((r) => {
							const said = routeSaid(r);
							return <AutomationRow key={r.name} kind="route" name={r.name} icon={WaypointsIcon} to={r.agent ?? r.run?.agent} about={`when ${said.when}: ${said.then}`} onOpen={() => openThing({ kind: "route", route: r })} />;
						})}
					</SidebarMenu>
				</LensSection>
			) : null}
			{woke.length ? <LensSection name="woke" label="Recently woke"><EntryRows label="Conversations that sources, schedules and routes wake" entries={woke} /></LensSection> : null}
		</>
	);
}

export function LensFilters() {
	const s = store;
	const pressed = [...s.lensChips];
	const toggled = (among: string[]) => (values: string[]) => {
		for (const chip of among) if (values.includes(chip) !== s.lensChips.has(chip)) s.toggleLensChip(chip);
	};
	const agents: LensScope = { every: "All agents", label: "Show one agent's conversations", value: s.lensAgent, options: s.agents.map((a) => ({ value: a.id, label: a.id })), onChange: (id) => s.filterLensAgent(id) };
	if (s.lens === "all") return <LensChips scope={agents} chips={[{ id: "unread", label: "Unread" }, { id: "working", label: "Working" }, { id: "pinned", label: "Pinned" }]} pressed={pressed} onChange={toggled(["unread", "working", "pinned"])} />;
	if (s.lens === "projects") return <LensChips scope={agents} chips={[{ id: "worktree", label: "Has worktree" }]} pressed={pressed} onChange={toggled(["worktree"])} />;
	if (s.lens === "worktrees") {
		const repos = [...new Set([...s.conversations.values()].flatMap((list) => list.flatMap((c) => (c.worktree ? [c.worktree.repo] : []))))];
		return <LensChips scope={{ every: "All repos", label: "Show one repository's worktrees", value: s.lensRepo, options: repos.map((repo) => ({ value: repo, label: tilde(repo) })), onChange: (repo) => s.filterLensRepo(repo) }} chips={[{ id: "dirty", label: "Dirty" }, { id: "ahead", label: "Ahead" }, { id: "stale", label: "Stale" }]} pressed={pressed} onChange={toggled(["dirty", "ahead", "stale"])} />;
	}
	if (s.lens === "automations") {
		const kind = AUTOMATION_KINDS.find((k) => s.lensChips.has(k));
		return <LensChips multiple={false} chips={[{ id: "everything", label: "All" }, { id: "sources", label: "Sources" }, { id: "schedules", label: "Schedules" }, { id: "routes", label: "Routes" }]} pressed={[kind ?? "everything"]} onChange={(values) => s.pickLensChip(AUTOMATION_KINDS, AUTOMATION_KINDS.find((k) => values.includes(k)))} />;
	}
	return null;
}

export function LensList() {
	const s = store;
	if (!s.agents.every((a) => s.conversations.has(a.id))) return <SidebarGroup className="gap-1"><AgentConversations skeleton /></SidebarGroup>;
	const entries = lensEntries();
	if (s.lens === "all") return <AllLens entries={entries} />;
	if (s.lens === "projects") return <ProjectsLens entries={entries} />;
	if (s.lens === "worktrees") return <WorktreesLens entries={entries} />;
	return <AutomationsLens entries={entries} />;
}
