import { readBoardView, writeBoardView } from '@/features/draft/model/board-view';
import { readDisplayStatsMode, writeDisplayStatsMode } from '@/features/draft/model/display-stats';
import { type DataMode } from '@draft-duck/core';
import { useState } from 'react';

export function useBoardPreferences() {
    const [simpleView, setSimpleView] = useState(() => readBoardView() === 'simple');
    const [displayStatsMode, setDisplayStatsMode] = useState<DataMode>(() => readDisplayStatsMode());
    function handleSimpleViewChange(on: boolean) {
        setSimpleView(on);
        writeBoardView(on ? 'simple' : 'full');
    }

    function changeDisplayMode(mode: DataMode) {
        setDisplayStatsMode(mode);
        writeDisplayStatsMode(mode);
    }
    return { simpleView, displayStatsMode, handleSimpleViewChange, changeDisplayMode };
}
