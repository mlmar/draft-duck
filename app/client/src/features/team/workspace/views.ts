export const VIEWS = [
    { key: 'roster', label: 'Roster' },
    { key: 'matchup', label: 'This week' },
    { key: 'season', label: 'Season' }
] as const;

export type WorkspaceSelection = (typeof VIEWS)[number]['key'];

export const DEFAULT_WORKSPACE_SELECTION: WorkspaceSelection = 'roster';
