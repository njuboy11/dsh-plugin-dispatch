/**
 * dsh-plugin-dispatch browser half (lazy-CJS bundle, no build step).
 *
 * Adds the global unique Bunny main conversation and its native dsh surfaces:
 * - a left-sidebar `Bunny` entry (HOC layer beside New Session) that creates
 *   or reopens the single global Bunny session (`bunny_ensure`);
 * - a collapsible right-sidebar panel tab `Bunny 工作台` on that session, built
 *   from dsh primitives and `--dsw-*` tokens: spaces, task list/detail
 *   (instruction, done criteria, reports, closure, deliverables, open task
 *   session, write actions), space brief (context.md), activity feed, memory
 *   ledger and reminders/periodic tasks;
 * - keeps the original Session panel activity (`调度任务`) for a Bunny
 *   session's dispatched tasks.
 */
(function () {
var CSS = [
  '.dshDsp_wb{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}',
  '.dshDsp_wbHead{flex:none;display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:8px 12px;padding:12px 14px 10px;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '@media (min-width:768px){[data-platform=darwin] .dshDsp_wbHead{padding-top:calc(12px + var(--dsh-frame-top-clearance,0px))}}',
  '.dshDsp_wbHeading{min-width:0;flex:1 1 150px}',
  '.dshDsp_wbTitleRow{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px}',
  '.dshDsp_wbTitle{margin:0;font-size:15px;font-weight:500;line-height:22px}',
  '.dshDsp_wbSub{margin:2px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
  '.dshDsp_wbActions{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:6px}',
  '.dshDsp_wbUpdated{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;white-space:nowrap}',
  '.dshDsp_spaceBar{flex:none;display:flex;align-items:center;gap:6px;padding:8px 12px;overflow-x:auto;border-bottom:.5px solid var(--dsw-alias-border-l1);scrollbar-width:thin}',
  '.dshDsp_spaceChip{flex:none;box-sizing:border-box;display:inline-flex;align-items:center;gap:5px;max-width:230px;padding:4px 9px;border:.5px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
  '.dshDsp_spaceChip:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_spaceChip[data-active=true]{background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}',
  '.dshDsp_spaceChip:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
  '.dshDsp_spaceChipName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}',
  '.dshDsp_count{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;font-variant-numeric:tabular-nums}',
  '.dshDsp_spaceFoot{flex:none;padding:6px 12px 8px;border-top:.5px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_mainCol{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base)}',
  '.dshDsp_spaceHead{flex:none;padding:10px 12px 0}',
  '.dshDsp_spaceHeadTop{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}',
  '.dshDsp_spaceTitle{margin:0;min-width:0;font-size:15px;font-weight:500;line-height:22px;overflow-wrap:anywhere}',
  '.dshDsp_spaceTags{flex:none;display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:5px}',
  '.dshDsp_spaceDesc{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
  '.dshDsp_spaceProj{margin:2px 0 0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;overflow-wrap:anywhere}',
  '.dshDsp_spaceMetaRow{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;margin-top:6px}',
  '.dshDsp_tabsWrap{flex:none;display:flex;align-items:center;gap:2px;padding:6px 10px 0;overflow-x:auto;border-bottom:.5px solid var(--dsw-alias-border-l1);scrollbar-width:thin}',
  '.dshDsp_tabBtn{flex:none;box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;padding:6px 7px 7px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;white-space:nowrap;cursor:pointer}',
  '.dshDsp_tabBtn:hover{color:var(--dsw-alias-label-primary)}',
  '.dshDsp_tabBtn[data-active=true]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-state-business-primary);font-weight:500}',
  '.dshDsp_tabBtn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_mainScroll{flex:1;min-height:0;overflow:auto;padding:8px 8px 20px}',
  '.dshDsp_detailView{display:flex;flex-direction:column;min-height:0}',
  '.dshDsp_detailBar{flex:none;display:flex;align-items:center;gap:8px;padding:2px 2px 8px}',
  '.dshDsp_detailBody{display:flex;flex-direction:column;min-width:0}',
  '.dshDsp_bunnySlot{display:flex;flex-direction:column;align-items:stretch;gap:6px;flex:1 1 auto;min-width:0}',
  '.dshDsp_bunnySlot[data-wide=false]{flex:none;align-items:flex-start;gap:4px}',
  '.dshDsp_bunnyBtn{box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:6px;height:38px;padding:8px 12px;margin:0;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-button-elevated-fill);color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;font-weight:500;line-height:22px;cursor:pointer;overflow:hidden}',
  '.dshDsp_bunnyBtn:hover{background:var(--dsw-alias-button-floating-hover)}',
  '.dshDsp_bunnyBtn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_bunnyBtn:disabled{opacity:.6;cursor:default}',
  '.dshDsp_bunnyBtn > svg{flex:none}',
  '.dshDsp_bunnyLabel{max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.dshDsp_bunnySlot[data-wide=false] .dshDsp_bunnyBtn{flex:none;width:36px;height:36px;padding:0;border-color:transparent;background:transparent}',
  '.dshDsp_bunnySlot[data-wide=false] .dshDsp_bunnyBtn:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_tabTitleIcon{flex:none;width:16px;height:16px;vertical-align:-2px}',
  '.dshDsp_assetTabIcon{flex:none}',
  '.dshDsp_taskRow{box-sizing:border-box;display:block;width:100%;text-align:left;margin:2px 0;padding:11px 12px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:inherit;font:inherit;cursor:pointer}',
  '.dshDsp_taskRow:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_taskRow[data-active=true]{background:var(--dsw-alias-interactive-bg-active)}',
  '.dshDsp_taskRow:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_taskTitleLine{display:flex;align-items:center;gap:7px;min-width:0}',
  '.dshDsp_taskTitle{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:500;line-height:20px}',
  '.dshDsp_taskMeta{display:flex;flex-wrap:wrap;gap:3px 10px;margin-top:4px;padding-left:17px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_taskExcerpt{margin:4px 0 0;padding-left:17px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}',
  '.dshDsp_detailHead{flex:none;padding:14px 12px 12px;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_eyebrow{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_detailTitleRow{display:flex;align-items:flex-start;gap:8px;margin-top:4px}',
  '.dshDsp_detailTitle{flex:1;min-width:0;margin:0;font-size:15px;font-weight:500;line-height:22px;overflow-wrap:anywhere}',
  '.dshDsp_metaGrid{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 12px;margin:12px 0 0;font-size:12px;line-height:18px}',
  '.dshDsp_metaLabel{color:var(--dsw-alias-label-tertiary);white-space:nowrap}',
  '.dshDsp_metaValue{min-width:0;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
  '.dshDsp_mono{font-family:var(--dsw-font-mono);font-size:11px;line-height:16px}',
  '.dshDsp_openRow{margin-top:12px}',
  '.dshDsp_openBtn{width:100%}',
  '.dshDsp_section{padding:12px 12px;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_section:last-child{border-bottom:0}',
  '.dshDsp_sectionTitle{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 7px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;font-weight:400}',
  '.dshDsp_bodyText{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_doneBox{padding:9px 10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-card-fill);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_report{margin:0 0 10px;padding:10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill)}',
  '.dshDsp_report:last-child{margin-bottom:0}',
  '.dshDsp_reportHead{display:flex;flex-wrap:wrap;align-items:center;gap:5px 8px;margin-bottom:6px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_reportBody{color:var(--dsw-alias-label-primary);font-size:12px;line-height:19px;overflow-wrap:anywhere}',
  '.dshDsp_markdown{overflow-wrap:anywhere}',
  '.dshDsp_markdown p{margin:0 0 6px}',
  '.dshDsp_markdown p:last-child{margin-bottom:0}',
  '.dshDsp_markdown ul,.dshDsp_markdown ol{margin:0 0 6px;padding-left:18px}',
  '.dshDsp_markdown pre{margin:6px 0;overflow:auto}',
  '.dshDsp_markdown :not(pre)>code{font-family:var(--dsw-font-mono);font-size:11px;background:var(--dsw-alias-markdown-inline-code);border-radius:var(--dsw-radius-xs);padding:1px 4px}',
  '.dshDsp_deliverable{display:flex;align-items:flex-start;gap:8px;padding:6px 0;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_deliverable:last-child{border-bottom:0}',
  '.dshDsp_deliverableIcon{flex:none;margin-top:1px;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_deliverableMain{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}',
  '.dshDsp_deliverableName{font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
  '.dshDsp_deliverablePath{font-family:var(--dsw-font-mono);font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
  '.dshDsp_deliverableNote{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
  '.dshDsp_checkRow{display:flex;align-items:flex-start;gap:8px;padding:6px 0;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_checkRow:last-child{border-bottom:0}',
  '.dshDsp_checkDot{flex:none;margin-top:4px}',
  '.dshDsp_checkMain{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}',
  '.dshDsp_checkTitle{display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary)}',
  '.dshDsp_checkType{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_checkValue{font-family:var(--dsw-font-mono);font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
  '.dshDsp_checkDetail{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
  '.dshDsp_reviewBox{display:flex;flex-direction:column;gap:7px;padding:10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill)}',
  '.dshDsp_reviewHead{display:flex;flex-wrap:wrap;align-items:center;gap:5px 8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary)}',
  '.dshDsp_reviewHeadMeta{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_reworkRow{display:flex;flex-direction:column;gap:2px;padding:7px 0;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_reworkRow:last-child{border-bottom:0}',
  '.dshDsp_reworkHead{display:flex;flex-wrap:wrap;align-items:center;gap:5px 8px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_subBlock{display:flex;flex-direction:column;gap:4px;margin-top:8px}',
  '.dshDsp_subTitle{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_list{margin:0;padding-left:18px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
  '.dshDsp_list li{margin:2px 0;overflow-wrap:anywhere}',
  '.dshDsp_issueList{margin:0;padding-left:18px;color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px}',
  '.dshDsp_issueList li{margin:2px 0;overflow-wrap:anywhere}',
  '.dshDsp_inlineMeta{display:flex;flex-wrap:wrap;gap:4px 10px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_note{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_queued{color:var(--dsw-alias-state-business-primary)}',
  '.dshDsp_error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_briefHead{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px;margin:0 4px 10px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_briefCard{margin:0 4px 10px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill)}',
  '.dshDsp_briefCard:last-child{margin-bottom:0}',
  '.dshDsp_briefTitle{margin:0 0 6px;font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-primary)}',
  '.dshDsp_briefEmpty{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
  '.dshDsp_activityRow{box-sizing:border-box;display:flex;align-items:flex-start;gap:9px;width:100%;padding:8px 8px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;font:inherit;text-align:left}',
  'button.dshDsp_activityRow{cursor:pointer}',
  'button.dshDsp_activityRow:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  'button.dshDsp_activityRow:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_activityDot{flex:none;margin-top:3px}',
  '.dshDsp_activityMain{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}',
  '.dshDsp_activityLine{display:flex;align-items:baseline;justify-content:space-between;gap:10px}',
  '.dshDsp_activityTitle{min-width:0;flex:1;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
  '.dshDsp_activityTime{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;white-space:nowrap}',
  '.dshDsp_activityDetail{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
  '.dshDsp_empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:48px 24px;text-align:center;color:var(--dsw-alias-label-secondary)}',
  '.dshDsp_emptyIcon{color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_emptyTitle{margin:0;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary)}',
  '.dshDsp_emptyHint{margin:0;max-width:360px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
  '.dshDsp_loadError{margin:4px 16px;padding:9px 10px;border:.5px solid var(--dsw-alias-state-error-secondary);border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;display:flex;align-items:center;justify-content:space-between;gap:10px}',
  '.dshDsp_panel{display:flex;flex-direction:column;gap:10px;padding:0 6px 8px 30px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
  '.dshDsp_meta{display:flex;flex-wrap:wrap;gap:4px 12px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_panelSection{display:flex;flex-direction:column;gap:4px;min-width:0}',
  '.dshDsp_label{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_text{margin:0;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_panelReport{display:flex;flex-direction:column;gap:3px;min-width:0;padding-left:8px;border-left:2px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_reportBodyLegacy{margin:0;padding:6px 8px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-markdown-code-block);color:var(--dsw-alias-label-primary);font:var(--dsw-font-markdown-code-block-small);line-height:18px;white-space:pre-wrap;word-break:break-word}',
  '.dshDsp_actions{display:flex;flex-wrap:wrap;gap:8px}',
  '.dshDsp_buttonLegacy{display:inline-flex;align-items:center;height:24px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;cursor:pointer}',
  '.dshDsp_buttonLegacy:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_buttonLegacy:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
  '.dshDsp_spaceActions{flex:none;padding:0 12px 8px}',
  '.dshDsp_spaceAddBtn{width:100%}',
  '.dshDsp_formContent{display:flex;flex-direction:column;gap:12px;padding:2px 0}',
  '.dshDsp_field{display:flex;flex-direction:column;gap:5px}',
  '.dshDsp_fieldLabel{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
  '.dshDsp_input{box-sizing:border-box;display:flex;align-items:center;width:100%;min-height:34px;padding:0 9px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base)}',
  '.dshDsp_input input{box-sizing:border-box;flex:1;min-width:0;height:32px;padding:0;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}',
  '.dshDsp_input:focus-within{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_textarea{box-sizing:border-box;width:100%;min-height:220px;padding:10px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:var(--dsw-font-mono);font-size:12px;line-height:19px;resize:vertical}',
  '.dshDsp_textarea:focus{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_reworkInput{min-height:74px}',
  '.dshDsp_formError{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_modalFooter{display:flex;justify-content:flex-end;gap:8px}',
  '.dshDsp_settingsForm{display:flex;flex-direction:column;gap:10px;padding:2px 0;min-width:0}',
  '.dshDsp_settingsSection{display:flex;flex-direction:column;gap:2px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill)}',
  '.dshDsp_settingsSectionTitle{margin:0 0 4px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;font-weight:400}',
  '.dshDsp_settingsRow{display:flex;flex-direction:column;gap:8px;padding:10px 0}',
  '.dshDsp_settingsDivider{height:.5px;background:var(--dsw-alias-border-l1);margin:2px 0}',
  '.dshDsp_settingsLabel{font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary)}',
  '.dshDsp_settingsDesc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
  '.dshDsp_settingsHint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
  '.dshDsp_settingsControls{display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px}',
  '.dshDsp_settingsControl{display:flex;flex-direction:column;gap:4px;flex:1 1 190px;min-width:0}',
  '.dshDsp_settingsControlLabel{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_select{box-sizing:border-box;width:100%;height:32px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer}',
  '.dshDsp_select:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_select:disabled{opacity:.6;cursor:default}',
  '.dshDsp_settingsResetRow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
  '.dshDsp_settingsError{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_settingsState{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:12px 0}',
  '.dshDsp_actionBar{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}',
  '.dshDsp_reworkBox{display:flex;flex-direction:column;gap:6px;margin-top:8px;padding:10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill)}',
  '.dshDsp_actionError{margin-top:8px;padding:8px 10px;border:.5px solid var(--dsw-alias-state-error-secondary);border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_reportFile{margin-top:8px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base)}',
  '.dshDsp_reportFileHead{display:flex;flex-wrap:wrap;align-items:center;gap:5px 8px;margin-bottom:4px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_reportFilePath{font-family:var(--dsw-font-mono);font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);margin-bottom:5px;overflow-wrap:anywhere}',
  '.dshDsp_memList{display:flex;flex-direction:column;gap:4px}',
  '.dshDsp_memGroup{display:flex;flex-direction:column;gap:6px;margin:0 4px 16px}',
  '.dshDsp_memGroupHead{display:flex;align-items:center;gap:8px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_memGroupTitle{font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-primary)}',
  '.dshDsp_memCard{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill)}',
  '.dshDsp_memTop{display:flex;flex-wrap:wrap;align-items:center;gap:6px}',
  '.dshDsp_memText{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_memMeta{display:flex;flex-wrap:wrap;gap:3px 10px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_reminderCard{display:flex;flex-direction:column;gap:5px;margin:0 4px 8px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-card-fill)}',
  '.dshDsp_reminderTop{display:flex;flex-wrap:wrap;align-items:center;gap:6px}',
  '.dshDsp_reminderTitle{font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
  '.dshDsp_reminderPrompt{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:19px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_wbTop{flex:none;padding:12px 14px 10px;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '@media (min-width:768px){[data-platform=darwin] .dshDsp_wbTop{padding-top:calc(12px + var(--dsh-frame-top-clearance,0px))}}',
  '.dshDsp_wbTopRow{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}',
  '.dshDsp_wbHeading{margin:0;min-width:0;font-size:15px;font-weight:500;line-height:22px;color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbTopActions{flex:none;display:flex;align-items:center;gap:4px}',
  '.dshDsp_wbIconBtn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:.5px solid transparent;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}',
  '.dshDsp_wbIconBtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbIconBtn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbIconBtn:disabled{opacity:.5;cursor:default}',
  '.dshDsp_wbIconBtnAccent{border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbScroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:10px 12px 20px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}',
  '.dshDsp_wbMenuWrap{position:relative;flex:none}',
  '.dshDsp_wbMenuBtn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}',
  '.dshDsp_wbMenuBtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbMenuBtn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbMenu{position:absolute;z-index:30;top:calc(100% + 4px);right:0;min-width:150px;padding:4px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-elevated,var(--dsw-alias-card-fill));box-shadow:0 6px 20px rgba(0,0,0,.16);display:flex;flex-direction:column;gap:1px}',
  '.dshDsp_wbMenuItem{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;text-align:left;white-space:nowrap;cursor:pointer}',
  '.dshDsp_wbMenuItem:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_wbMenuItem:disabled{opacity:.5;cursor:default}',
  '.dshDsp_wbMenuIcon{flex:none;display:inline-flex;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_wbMenuLabel{min-width:0;overflow:hidden;text-overflow:ellipsis}',
  '.dshDsp_wbSearch{flex:none;box-sizing:border-box;display:flex;align-items:center;gap:6px;min-height:32px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base)}',
  '.dshDsp_wbSearch:focus-within{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbSearchIcon{flex:none;display:inline-flex;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_wbSearchInput{flex:1;min-width:0;height:30px;padding:0;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}',
  '.dshDsp_wbSearchInput::placeholder{color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_wbSearchClear{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}',
  '.dshDsp_wbSearchClear:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbActivity{flex:none;display:flex;flex-direction:column;gap:4px}',
  '.dshDsp_wbActivityHead{display:flex;align-items:center}',
  '.dshDsp_wbActivityToggle{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;padding:3px 2px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
  '.dshDsp_wbActivityToggle:hover{color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbActivityTitle{font-weight:500}',
  '.dshDsp_wbActivityCount{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;font-variant-numeric:tabular-nums}',
  '.dshDsp_wbActivityList{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:1px;padding:4px 0 2px}',
  '.dshDsp_wbActivityItem{display:block;min-width:0}',
  '.dshDsp_wbActivitySpace{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_wbChevron{flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .12s ease}',
  '.dshDsp_wbChevron[data-open=true]{transform:rotate(180deg)}',
  '.dshDsp_quiet{margin:0;padding:6px 2px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
  '.dshDsp_wbSpaceList{flex:none;margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px}',
  '.dshDsp_wbSpaceRow{min-width:0;border:.5px solid transparent;border-radius:var(--dsw-radius-md)}',
  '.dshDsp_wbSpaceRowExpanded{background:var(--dsw-alias-card-fill);border-color:var(--dsw-alias-border-l1)}',
  '.dshDsp_wbSpaceHead{display:flex;align-items:center;gap:4px;min-width:0;padding:2px 2px 2px 0}',
  '.dshDsp_wbSpaceToggle{box-sizing:border-box;flex:1;min-width:0;display:flex;align-items:center;gap:5px;padding:7px 4px 7px 8px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}',
  '.dshDsp_wbSpaceToggle:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_wbSpaceToggle:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbPinMark{flex:none;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_wbSpaceName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbSpaceCount{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;font-variant-numeric:tabular-nums}',
  '.dshDsp_wbSpaceTime{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;white-space:nowrap}',
  '.dshDsp_wbSpaceBody{display:flex;flex-direction:column;gap:6px;padding:0 10px 10px 12px}',
  '.dshDsp_wbSpaceProgressBlock{display:flex;flex-direction:column;gap:2px;min-width:0;padding:4px 2px 0}',
  '.dshDsp_wbSpaceProgressToggle{box-sizing:border-box;display:inline-flex;align-self:flex-start;align-items:center;gap:4px;padding:4px 2px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:16px;cursor:pointer}',
  '.dshDsp_wbSpaceProgressToggle:hover{color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbSpaceProgressToggle:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbSpaceProgressTitle{font-weight:500}',
  '.dshDsp_wbSpaceProgressChevron{display:inline-flex;align-items:center;color:var(--dsw-alias-label-tertiary);transition:transform .12s ease}',
  '.dshDsp_wbSpaceProgressChevron[data-open=true]{transform:rotate(180deg)}',
  '.dshDsp_wbSpaceProgress{margin:0;padding:0 2px 2px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:19px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_wbGroup{display:flex;flex-direction:column;gap:2px;min-width:0}',
  '.dshDsp_wbGroupHead{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}',
  '.dshDsp_wbGroupToggle{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;padding:2px 2px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:16px;cursor:pointer}',
  '.dshDsp_wbGroupToggle:hover{color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbGroupTitle{font-weight:500}',
  '.dshDsp_wbLinkBtn{flex:none;padding:2px 4px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:16px;cursor:pointer}',
  '.dshDsp_wbLinkBtn:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_wbTaskList{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:1px}',
  '.dshDsp_wbTaskRow{box-sizing:border-box;display:flex;align-items:flex-start;gap:7px;min-width:0;padding:6px 4px;border-radius:var(--dsw-radius-sm);cursor:pointer}',
  '.dshDsp_wbTaskRow:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_wbTaskRow:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbTaskRowDetail{padding:8px 6px;border-bottom:.5px solid var(--dsw-alias-border-l1);border-radius:0}',
  '.dshDsp_wbTaskRowDetail:last-child{border-bottom:0}',
  '.dshDsp_wbStatusGlyph{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-top:2px;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_wbStatusGlyph[data-group=running]{color:var(--dsw-alias-state-business-primary)}',
  '.dshDsp_wbStatusGlyph[data-group=finished]{color:var(--dsw-alias-state-success-primary,var(--dsw-alias-label-tertiary))}',
  '.dshDsp_wbTaskBody{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
  '.dshDsp_wbTaskHead{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}',
  '.dshDsp_wbTaskTitle{min-width:0;flex:1;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
  '.dshDsp_wbTaskTime{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;white-space:nowrap}',
  '.dshDsp_wbTaskRowDetail .dshDsp_wbTaskTitle{font-size:13px;line-height:20px;font-weight:500}',
  '.dshDsp_wbTaskMetaRow{display:flex;align-items:center;gap:5px;min-width:0}',
  '.dshDsp_wbTaskMetaRow .dshDsp_wbStatusGlyph{margin-top:0;width:14px;height:14px}',
  '.dshDsp_wbTaskMetaLabel{min-width:0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;overflow-wrap:anywhere}',
  '.dshDsp_wbTaskNote{margin:1px 0 0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;overflow-wrap:anywhere}',
  '.dshDsp_wbTaskError{margin:1px 0 0;color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:16px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_wbTaskLinks{margin:3px 0 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:3px 8px}',
  '.dshDsp_wbTaskLink{min-width:0;max-width:100%}',
  '.dshDsp_wbTaskLinkAnchor,.dshDsp_wbTaskLinkLabel{display:inline-flex;align-items:center;gap:3px;max-width:100%;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;text-decoration:none}',
  '.dshDsp_wbTaskLinkAnchor:hover{color:var(--dsw-alias-state-business-primary);text-decoration:underline}',
  '.dshDsp_wbTaskLinkAnchor span,.dshDsp_wbTaskLinkLabel span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.dshDsp_wbTaskChevron{flex:none;margin-top:3px;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_wbAssetList{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:1px}',
  '.dshDsp_wbAssetRow{display:flex;align-items:center;gap:8px;min-width:0;padding:4px 4px;border-radius:var(--dsw-radius-sm)}',
  '.dshDsp_wbAssetRow:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_wbAssetOpen{box-sizing:border-box;flex:1;min-width:0;display:flex;align-items:center;gap:6px;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer}',
  '.dshDsp_wbAssetOpen:hover{color:var(--dsw-alias-state-business-primary)}',
  '.dshDsp_wbAssetOpen:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbAssetIcon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_wbAssetIcon[data-kind=markdown]{color:var(--dsw-alias-state-business-primary)}',
  '.dshDsp_wbAssetIcon[data-kind=image]{color:var(--dsw-alias-state-success-primary,#2e7d32)}',
  '.dshDsp_wbAssetIcon[data-kind=pdf]{color:var(--dsw-alias-state-error-primary)}',
  '.dshDsp_wbAssetIcon[data-kind=link]{color:var(--dsw-alias-state-business-primary)}',
  '.dshDsp_wbAssetIcon[data-kind=code]{color:var(--dsw-alias-state-warning-primary,#b26a00)}',
  '.dshDsp_wbAssetIcon[data-kind=office]{color:var(--dsw-alias-state-warning-primary,#b26a00)}',
  '.dshDsp_wbAssetIcon[data-kind=text]{color:var(--dsw-alias-label-secondary)}',
  '.dshDsp_wbAssetName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.dshDsp_wbAssetTime{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;white-space:nowrap}',
  '.dshDsp_wbDetail{display:flex;flex-direction:column;gap:8px;min-width:0}',
  '.dshDsp_wbDetailTop{display:flex;align-items:center;min-width:0}',
  '.dshDsp_wbBackBtn{box-sizing:border-box;display:inline-flex;align-items:center;gap:2px;padding:3px 6px 3px 2px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
  '.dshDsp_wbBackBtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbBackBtn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbDetailTitleRow{display:flex;align-items:flex-start;gap:6px;min-width:0}',
  '.dshDsp_wbDetailName{flex:1;min-width:0;margin:0;font-size:15px;font-weight:500;line-height:22px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
  '.dshDsp_wbDetailSection{display:flex;flex-direction:column;gap:2px;min-width:0}',
  '.dshDsp_wbDetailSectionTitle{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;font-weight:400}',
  '.dshDsp_wbDetailText{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:19px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.dshDsp_wbDetailProject{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;overflow-wrap:anywhere}',
  '.dshDsp_wbTabs{flex:none;display:flex;align-items:center;gap:2px;margin-top:2px;padding:0 2px;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_wbTab{box-sizing:border-box;display:inline-flex;align-items:center;padding:6px 8px 7px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;white-space:nowrap;cursor:pointer}',
  '.dshDsp_wbTab:hover{color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbTab[data-active=true]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-state-business-primary);font-weight:500}',
  '.dshDsp_wbTab:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbDetailPanel{display:flex;flex-direction:column;gap:6px;min-width:0}',
  '.dshDsp_wbTaskFilter{display:flex;flex-wrap:wrap;align-items:center;gap:6px}',
  '.dshDsp_wbTaskFilterCaption{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
  '.dshDsp_wbSelect{box-sizing:border-box;height:26px;padding:0 6px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
  '.dshDsp_wbSelect:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_wbAssetFilters{display:flex;flex-wrap:wrap;align-items:center;gap:4px}',
  '.dshDsp_wbFilterChip{box-sizing:border-box;padding:3px 9px;border:.5px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:16px;cursor:pointer}',
  '.dshDsp_wbFilterChip:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_wbFilterChip[data-active=true]{background:var(--dsw-alias-interactive-bg-active);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);font-weight:500}',
  '.dshDsp_wbAssetGroup{display:flex;flex-direction:column;gap:2px;min-width:0;margin-top:4px}',
  '.dshDsp_wbAssetGroupTitle{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;font-weight:500}',
  '.dshDsp_wbAssetGroupCount{flex:none;color:var(--dsw-alias-label-tertiary);font-weight:400;font-variant-numeric:tabular-nums}',
  '.dshDsp_wbTaskView{display:flex;flex-direction:column;min-width:0}',
  '.dshDsp_wbModalBody{max-height:60vh;overflow-y:auto;padding:2px 0;scrollbar-width:thin}',
  '.dshDsp_wbFlash{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:40;padding:5px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-elevated,var(--dsw-alias-card-fill));color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;box-shadow:0 4px 14px rgba(0,0,0,.16);white-space:nowrap}',
  '.dshDsp_wbTaskTrail{flex:none;display:flex;align-items:center;gap:2px}',
  '.dshDsp_wbRowMenu{display:none;align-items:center;justify-content:center}',
  '.dshDsp_wbSpaceHead:hover .dshDsp_wbRowMenu,.dshDsp_wbTaskRow:hover .dshDsp_wbRowMenu,.dshDsp_wbSpaceHead:has(:focus-visible) .dshDsp_wbRowMenu,.dshDsp_wbTaskRow:has(:focus-visible) .dshDsp_wbRowMenu,.dshDsp_wbRowMenu[data-open=true]{display:flex}',
  '.dshDsp_wbSpaceHead:hover .dshDsp_wbSpaceTime,.dshDsp_wbTaskRow:hover .dshDsp_wbTaskTime,.dshDsp_wbSpaceHead:has(:focus-visible) .dshDsp_wbSpaceTime,.dshDsp_wbTaskRow:has(:focus-visible) .dshDsp_wbTaskTime,.dshDsp_wbSpaceHead:has(.dshDsp_wbRowMenu[data-open=true]) .dshDsp_wbSpaceTime,.dshDsp_wbTaskRow:has(.dshDsp_wbRowMenu[data-open=true]) .dshDsp_wbTaskTime{display:none}',
  '.dshDsp_bunnyGlyph{display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;color:inherit}',
  '[class*="panelEntry"]:has([data-dispatch-bunny-entry][data-dispatch-bunny-entry-active="true"]){background-color:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_bunnyRedirect{display:none}',
  '[data-dockkit-tab]:has([data-dispatch-workbench-tab-title]) [data-dockkit-tab-close]{display:none!important}',
  '[data-dockkit-float-grip]:has([data-dispatch-workbench-tab-title]) [data-dockkit-float-close]{display:none!important}',
  '[data-sidebar-right-panel] [data-dockkit-strip-tabs] > div:not([data-dockkit-tab]){width:4px}',
  '[data-sidebar-right-panel] [data-dockkit-strip-tabs] [data-dockkit-tab]{padding-left:4px}',
  '[data-sidebar-right-panel] [data-dockkit-strip-tabs] [data-dockkit-tab-title] > svg{flex:none}',
  '[data-sidebar-right-panel] [data-dockkit-strip-tabs] > [data-dockkit-tab]:has([data-dispatch-workbench-tab-title]){position:sticky;left:0;z-index:2;flex-shrink:0;background-color:var(--dsw-alias-bg-base)}',
  '[data-sidebar-right-panel] [data-dockkit-strip-tabs] > [data-dockkit-tab]:has([data-dispatch-workbench-tab-title]) [data-dockkit-tab-title]{mask-image:none}',
  '@media (hover:hover){[data-sidebar-right-panel] [data-dockkit-strip-tabs] > [data-dockkit-tab]:has([data-dispatch-workbench-tab-title]):hover{background-color:var(--dsw-alias-interactive-bg-hover-solid,var(--dsw-alias-interactive-bg-hover))}}',
  '[data-sidebar-right-panel] [data-dockkit-strip-tabs] > [data-dockkit-tab]:has([data-dispatch-workbench-tab-title])[aria-selected="true"]{background-color:var(--dsw-alias-markdown-tag)}',
  '[data-sidebar-right-panel] [data-dockkit-strip-tabs] > [data-dockkit-tab][aria-selected="true"]{z-index:3}',
  '[data-composer-card]:has([data-dispatch-bunny-assistant-model]) [data-slot="conversation.input.model"]{display:none!important}',
  '[data-composer-card]:has([data-dispatch-task-model-select]) [data-slot="conversation.input.model"]{display:none!important}',
  '.dshDsp_modelBadge{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:28px;max-width:240px;padding:0 8px;border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:16px;white-space:nowrap;user-select:none;cursor:default}',
  '.dshDsp_modelIcon{flex:none;opacity:.85}',
  '.dshDsp_modelBadgeLabel,.dshDsp_taskModelLabel{min-width:0;overflow:hidden;text-overflow:ellipsis}',
  '.dshDsp_taskModelAnchor{display:inline-flex;align-items:center;height:28px;flex:none}',
  '.dshDsp_taskModelBtn{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:28px;max-width:240px;padding:0 6px 0 8px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:16px;white-space:nowrap;cursor:pointer}',
  '.dshDsp_taskModelBtn:hover,.dshDsp_taskModelBtn[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_taskModelBtn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_taskModelBtn:disabled{opacity:.6;cursor:default}',
  '.dshDsp_taskModelChevron{flex:none;opacity:.7}',
  '.dshDsp_taskModelMenu{min-width:220px;max-width:340px}',
  '[data-sidebar-right-panel] [data-dockkit-add-tab]{display:none!important}',
  '[data-sidebar-right-panel] [data-dockkit-strip-fill]:has(> .dshDsp_tabsMenuAnchor){flex:1 1 28px;min-width:28px;display:flex;align-items:center}',
  '.dshDsp_tabsMenuAnchor{display:inline-flex;align-items:center;height:28px;flex:none}',
  '.dshDsp_tabsMenuBtn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);line-height:1;cursor:pointer}',
  '.dshDsp_tabsMenuBtn:hover,.dshDsp_tabsMenuBtn[aria-expanded=true]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_tabsMenuBtn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_tabsMenuBtn svg{width:15px;height:15px}',
  '.dshDsp_tabsMenuList{min-width:200px;max-width:340px}',
  '.dshDsp_tabsActionAnchor{display:inline-flex;align-items:center;flex:none}',
  '.dshDsp_tabsActionList{min-width:144px}',
  '.dshDsp_tabsMenuRow{position:relative;display:flex;align-items:center;min-height:34px;border-radius:var(--dsw-radius-md)}',
  '@media (hover:hover){.dshDsp_tabsMenuRow:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
  '.dshDsp_tabsMenuRow[data-selected=true],.dshDsp_tabsMenuRow[data-actions-open=true],.dshDsp_tabsMenuRow:has(:focus-visible){background:var(--dsw-alias-interactive-bg-hover)}',
  '.dshDsp_tabsMenuRowMain{box-sizing:border-box;display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0;min-height:34px;padding:6px 4px 6px 8px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}',
  '.dshDsp_tabsMenuRowMain:focus-visible{outline:none}',
  '.dshDsp_tabsMenuIcon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-label-tertiary)}',
  '.dshDsp_tabsMenuIcon[data-icon-type=workbench]{color:var(--dsw-alias-label-primary)}',
  '.dshDsp_tabsMenuIcon[data-icon-type=task]{color:var(--dsw-alias-label-secondary)}',
  '.dshDsp_tabsMenuIcon[data-kind=markdown]{color:var(--dsw-alias-state-business-primary)}',
  '.dshDsp_tabsMenuIcon[data-kind=image]{color:var(--dsw-alias-state-success-primary,#2e7d32)}',
  '.dshDsp_tabsMenuIcon[data-kind=pdf]{color:var(--dsw-alias-state-error-primary)}',
  '.dshDsp_tabsMenuIcon[data-kind=link]{color:var(--dsw-alias-state-business-primary)}',
  '.dshDsp_tabsMenuIcon[data-kind=code]{color:var(--dsw-alias-state-warning-primary,#b26a00)}',
  '.dshDsp_tabsMenuIcon[data-kind=office]{color:var(--dsw-alias-state-warning-primary,#b26a00)}',
  '.dshDsp_tabsMenuIcon[data-kind=text]{color:var(--dsw-alias-label-secondary)}',
  '.dshDsp_tabsMenuRowLabel{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.dshDsp_tabsMenuRowMore{display:inline-flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;margin:0 2px 0 0;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);line-height:1;cursor:pointer}',
  '.dshDsp_tabsMenuRowMore:hover,.dshDsp_tabsMenuRowMore[aria-expanded=true]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-active)}',
  '.dshDsp_tabsMenuRowMore:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}',
  '.dshDsp_tabsMenuRowMore:disabled{opacity:.4;cursor:default}',
  '.dshDsp_tabsMenuRowMore svg{width:14px;height:14px}',
  '.dshDsp_linkPreview{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
  '.dshDsp_linkBar{flex:none;display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
  '.dshDsp_linkUrl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
  '.dshDsp_linkOpen{flex:none;color:var(--dsw-alias-state-business-primary);font-size:12px;line-height:18px;text-decoration:none;white-space:nowrap}',
  '.dshDsp_linkOpen:hover{text-decoration:underline}',
  '.dshDsp_linkFrame{flex:1;width:100%;min-height:0;border:0;background:var(--dsw-alias-bg-base)}',
  '.dshDsp_linkHint{flex:none;margin:0;padding:6px 10px;border-top:.5px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
].join('')

window.__ModuleLoader__.load({
  id: 'dsh-plugin-dispatch',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    var React = require('react')
    var ReactDOM = null
    try { ReactDOM = require('react-dom') } catch (err) { ReactDOM = null }
    var P = require('@deepseek-ai/dsh-client-ui-primitives/client')
    var h = React.createElement

    var NS = 'dispatch'
    var POLL_MS = 1500
    var WB_POLL_MS = 1800
    var API_TASKS = 'api/dsh-plugin-dispatch/tasks'
    var API_WORKBENCH = 'api/dsh-plugin-dispatch/workbench'
    var API_ACTIONS = 'api/dsh-plugin-dispatch/actions'
    var API_BUNNY = 'api/dsh-plugin-dispatch/bunny'
    var API_SETTINGS = 'api/dsh-plugin-dispatch/bunny-settings'
    var BUNNY_TAB_ID = 'dsh-plugin-dispatch/workbench'
    var BUNNY_TAB_KIND = 'dispatchWorkbench'
    var HOST_SUBAGENT_CHAT_TAB_ID = '@deepseek-ai/dsh-client-ui-subagent'
    var HOST_TEXT_PREVIEW_TAB_ID = '@deepseek-ai/dsh-client-ui-sidebar-documentpreview'
    var LINK_TAB_ID = 'dsh-plugin-dispatch/link-preview'
    var LINK_TAB_KIND = 'dispatchLink'
    var BUNNY_PANEL_ID = 'dsh-plugin-dispatch-bunny'
    var EMPTY = Object.freeze([])

    var zh = {
      'workbench.panel': 'Bunny 工作台',
      'workbench.title': 'Bunny 工作台',
      'bunny.entry': 'Bunny',
      'bunny.entryTitle': '打开 Bunny 主对话',
      'bunny.openFailed': '打开 Bunny 主对话失败：{error}',
      'task.back': '返回任务列表',
      'workbench.subtitle': '事项、简报、任务与动态',
      'workbench.summary': '{spaces} 个事项 · {tasks} 个任务 · {running} 个运行中',
      'workbench.updatedAt': '更新于 {time}',
      'workbench.refresh': '刷新',
      'workbench.loading': '加载中…',
      'workbench.loadFailed': '加载失败：{error}',
      'workbench.retry': '重试',
      'workbench.noSpaces': '还没有事项',
      'workbench.noSpacesHint': '在左栏「Bunny」主对话里让主控创建事项、写入 context.md 并派发任务，这里会实时显示。',
      'workbench.emptySpace': '该事项下还没有任务',
      'workbench.emptySpaceHint': '在 Bunny 主对话里用 assignment_create 指定这个事项派发任务。',
      'space.listTitle': '我的事项',
      'space.taskCount': '{count} 个任务',
      'space.project': '项目：{project}',
      'space.running': '运行中 {count}',
      'space.awaiting': '待结案 {count}',
      'space.foot': '由 Bunny 主控维护，界面实时同步',
      'tab.tasks': '任务',
      'tab.brief': '事项简报',
      'tab.activity': '动态流',
      'tab.label': '事项视图',
      'task.roundShort': '第 {round} 轮',
      'task.selectHint': '选择任务查看详情',
      'task.selectHintDetail': '点击任务列表中的一项，可查看指令、完成标准、每轮回报、结案与交付物。',
      'task.openSession': '打开任务会话',
      'task.detailEyebrow': '任务详情',
      'task.meta.space': '所属事项',
      'task.meta.model': '模型',
      'task.meta.round': '轮次',
      'task.meta.session': '任务会话',
      'task.meta.created': '创建',
      'task.meta.updated': '更新',
      'task.noReports': '尚无回报',
      'task.runningNote': '任务执行结束后会自动回报主控，并作为新一轮消息唤醒主控核对。',
      'section.instruction': '任务指令',
      'section.doneWhen': '完成标准',
      'section.reports': '任务回报',
      'section.summary': '结案摘要',
      'section.deliverables': '交付物',
      'deliverable.empty': '未登记交付物',
      'deliverable.emptyRunning': '任务完成后由主控登记交付物',
      'summary.closed': '主控已结案。',
      'report.head': '第 {round} 轮 · {status}',
      'report.status.completed': '执行完成',
      'report.status.failed': '执行失败',
      'report.pending': '等待主控上线后投递',
      'report.busyQueued': '主控正忙，已排队',
      'report.busyQueuedDone': '主控忙时排队，已投递',
      'report.empty': '（无文本回报）',
      'brief.title': '事项简报',
      'brief.source': 'context.md',
      'brief.updatedAt': 'context.md 更新于 {time}',
      'brief.empty': '（暂无）',
      'brief.untitled': '未命名章节',
      'activity.title': '动态流',
      'activity.empty': '该事项暂无动态',
      'activity.emptyHint': '事项、简报和任务的变更会出现在这里。',
      'status.running': '执行中',
      'status.completed': '已回报 · 待结案',
      'status.failed': '执行失败',
      'status.closed': '已结案',
      'status.cancelled': '已取消',
      'status.interrupted': '已中断（重启）',
      'status.queued': '排队中',
      'status.verifying': '核对中',
      'status.stopped': '已停止',
      'status.taken_over': '已接手',
      'section.checks': '机器检查',
      'section.review': '独立复核',
      'section.rework': '返工 / 重试记录',
      'section.evidence': '核对证据',
      'section.openIssues': '遗留问题',
      'check.file_exists': '文件存在',
      'check.file_contains': '文件包含',
      'check.file_not_contains': '文件不包含',
      'check.heading_contains': '标题包含',
      'check.passed': '通过',
      'check.failed': '未通过',
      'verification.pending': '待检查',
      'verification.skipped': '未设置机器检查',
      'verification.passed': '全部通过',
      'verification.failed': '未通过',
      'verification.error': '检查异常',
      'verification.count': '{passed}/{total} 通过',
      'checks.none': '未设置机器检查',
      'review.none': '尚未派发独立复核',
      'review.running': '复核中',
      'review.passed': '复核通过',
      'review.failed': '复核不通过',
      'review.error': '复核异常',
      'review.summary': '复核摘要',
      'review.evidence': '复核证据',
      'review.issues': '复核问题',
      'review.openSession': '打开复核会话',
      'review.history': '历史复核 {count} 次',
      'review.autoRework': '不通过自动返工',
      'rework.count': '返工 {count}/{max}',
      'retry.count': '重试 {count}/{max}',
      'rework.source.coordinator': '主控返工',
      'rework.source.auto_review': '复核自动返工',
      'rework.feedback': '返工要求',
      'rework.empty': '暂无返工或重试记录',
      'summary.evidence': '核对证据',
      'summary.openIssues': '遗留问题',
      'summary.noOpenIssues': '无遗留问题',
      'summary.takenOver': '主控已接手，可在核对后结案。',
      'report.suppressed': '未投递（自动重试）',
      'report.suppressedReason': '未投递（任务已停止/接手）',
      'space.queued': '排队 {count}',
      'status.completed': '已回报 · 待核对（旧）',
      'status.failed': '执行失败（旧）',
      'status.interrupted': '已中断（旧）',
      'task.checksShort': '检查 {passed}/{total}',
      'task.reviewShort': '复核 {status}',
      'task.reworkShort': '返工 {count}',
      'task.retryShort': '重试 {count}',
      'task.meta.stopReason': '停止原因',
      'task.meta.failureType': '失败类型',
      'task.meta.rework': '返工 / 重试',
      'failure.type': '失败类型',
      'failure.empty_turn': '模型回合空转',
      'failure.timeout': '执行超时',
      'failure.model_error': '模型/执行错误',
      'hover.model': '模型：{model}',
      'hover.session': '任务会话：{session}',
      'hover.reply': '最新回报：{reply}',
      'hover.conclusion': '结案：{conclusion}',
      'hover.failureType': '失败类型：{type}',
      'hover.error': '错误：{error}',
      'meta.status': '状态：{status}',
      'meta.model': '模型：{model}',
      'meta.effort': 'effort={effort}',
      'meta.round': '轮次：{round}',
      'meta.session': '任务会话：{session}',
      'meta.space': '事项：{space}',
      'section.title': '调度任务',
      'action.openSession': '打开任务会话',
      'common.copy': '复制',
      'common.copied': '已复制',
      'common.footnotes': '脚注',
      'common.noData': '暂无数据',
      'common.cancel': '取消',
      'common.save': '保存',
      'common.saving': '保存中…',
      'common.close': '关闭',
      'workbench.newSpace': '新建事项',
      'space.edit': '编辑事项',
      'brief.edit': '编辑简报',
      'action.save': '保存',
      'action.cancel': '取消',
      'action.close': '关闭',
      'action.saving': '保存中…',
      'action.failed': '操作失败：{error}',
      'action.success': '操作成功',
      'form.space.createTitle': '新建事项',
      'form.space.editTitle': '编辑事项',
      'form.space.name': '名称',
      'form.space.goal': '目标',
      'form.space.project': '关联项目（可选）',
      'form.space.namePlaceholder': '事项名称',
      'form.space.goalPlaceholder': '事项整体目标',
      'form.space.projectPlaceholder': '路径、仓库或项目名称',
      'form.space.required': '名称和目标不能为空',
      'form.context.title': '编辑 context.md',
      'form.context.hint': '直接编辑完整 Markdown，保存后写入事项的 context.md 文件。',
      'form.context.save': '保存简报',
      'tab.memory': '记忆账本',
      'tab.reminders': '定时提醒',
      'memory.emptyGroup': '该分类暂无条目',
      'memory.empty': '记忆账本暂无条目',
      'memory.emptyHint': '主控在会话中用 memory_add 记录纠正、约束和待答问题，这里会实时显示。',
      'memory.type.correction': '纠正',
      'memory.type.constraint': '约束',
      'memory.type.open_question': '待答问题',
      'memory.status.open': '进行中',
      'memory.status.closed': '已关闭',
      'memory.note': '备注：{note}',
      'memory.closedAt': '关闭于 {time}',
      'memory.closedNote': '关闭说明：{note}',
      'memory.space': '事项：{space}',
      'memory.global': '全局',
      'memory.updatedAt': '更新于 {time}',
      'reminders.empty': '尚未设置提醒或周期任务',
      'reminders.emptyHint': '主控在会话中用 schedule_create 设置一次性提醒或周期任务；到点会作为新一轮唤醒主控。',
      'reminders.kind.one_off': '一次性提醒',
      'reminders.kind.periodic': '周期任务',
      'reminders.status.scheduled': '已排期',
      'reminders.status.done': '已完成',
      'reminders.status.cancelled': '已取消',
      'reminders.status.paused': '已暂停',
      'reminders.next': '下次触发 {time}',
      'reminders.due': '首次计划 {time}',
      'reminders.interval': '每 {seconds} 秒',
      'reminders.fireCount': '已触发 {count} 次',
      'reminders.lastFired': '最近触发 {time}',
      'reminders.lastDelivered': '最近送达 {time}',
      'reminders.space': '事项：{space}',
      'reminders.prompt': '触发内容',
      'section.reportFile': '任务报告文件',
      'reportFile.exists': '已写入（{size} 字节）',
      'reportFile.missing': '报告文件缺失',
      'reportFile.truncated': '内容已截断',
      'reportFile.empty': '（报告文件为空）',
      'deliverable.verified': '文件存在',
      'deliverable.missing': '文件不存在',
      'deliverable.checkedAt': '校验于 {time}',
      'deliverable.size': '{size} 字节',
      'task.actionsTitle': '任务操作',
      'action.task.stop': '停止',
      'action.task.cancel': '取消任务',
      'action.task.resume': '续跑',
      'action.task.rework': '返工',
      'action.task.complete': '标记完成',
      'action.task.reworkLabel': '返工反馈（必填）',
      'action.task.reworkPlaceholder': '写明需要执行会话修正的问题',
      'action.task.reworkRequired': '返工反馈不能为空',
      'action.task.busy': '操作中…',
      'action.task.done': '已完成操作',
      'settings.trigger': 'Bunny 设置',
      'settings.title': 'Bunny 设置',
      'settings.loading': '正在加载模型方案…',
      'settings.loadFailed': '加载模型设置失败：{error}',
      'settings.retry': '重试',
      'settings.sectionModels': '模型',
      'settings.main.title': 'Bunny 助手模型',
      'settings.main.desc': 'Bunny 自己对话用的模型（主模型）',
      'settings.main.syncHint': '修改后会同步到 Bunny 主对话后续轮次；主对话输入框只显示当前助手模型，改模型请在这里设置。',
      'settings.main.followDefault': '当前跟随默认：{model}',
      'settings.task.title': '任务模型',
      'settings.task.desc': 'Bunny 派发的任务用的模型',
      'settings.task.syncHint': '修改后对之后新建的任务和续跑、返工、恢复中的旧任务生效。',
      'settings.task.followDefault': '当前跟随默认：{model}',
      'settings.task.savedHint': '已自定义（默认：{model}）',
      'settings.task.reset': '恢复默认',
      'settings.model': '模型',
      'settings.effort': '思考强度',
      'settings.selectModel': '请选择模型',
      'settings.selectModelRequired': '请选择可用的模型',
      'settings.effort.providerDefault': '跟随模型默认',
      'settings.effort.none': '该模型无思考档位',
      'settings.save': '保存',
      'settings.saving': '保存中…',
      'settings.cancel': '取消',
      'settings.close': '关闭',
      'settings.saveFailed': '保存失败：{error}',
      'model.unknown': '未知模型',
      'model.badge.tooltip': '助手模型：{main}\n任务模型：{task}',
      'taskModel.selectLabel': '选择模型，当前 {model}，推理等级 {effort}',
      'taskModel.selectLabelNoEffort': '选择模型，当前 {model}',
      'taskModel.saveFailed': '设置任务会话模型失败：{error}',
      'wb.mySpaces': '我的事项',
      'wb.more': '更多',
      'wb.memory': '记忆账本',
      'wb.reminders': '定时提醒',
      'wb.searchLabel': '搜索事项',
      'wb.searchClear': '清除搜索',
      'wb.activity': '动态',
      'wb.activityCount': '共 {count} 条动态',
      'wb.activityEmpty': '暂无动态',
      'wb.group.assets': '资料',
      'wb.group.running': '进行中',
      'wb.group.todo': '待办',
      'wb.group.finished': '已结束 · {count}',
      'wb.group.all': '全部',
      'wb.spaceEmpty': '这个事项还没有任务和资料',
      'wb.spacesEmptyTitle': '还没有事项',
      'wb.spacesEmptyHint': '用右上角的 + 新建一个，Bunny 派发的任务会归到它下面。',
      'wb.searchEmptyTitle': '没有找到匹配的事项',
      'wb.searchEmptyHint': '换个关键词试试。',
      'wb.loadingSpaces': '正在加载事项…',
      'wb.space.menu': '{name} 的更多操作',
      'wb.space.pin': '置顶',
      'wb.space.unpin': '取消置顶',
      'wb.space.detail': '详情',
      'wb.task.menu': '{title} 的更多操作',
      'wb.task.openSession': '打开任务会话',
      'wb.task.copySessionId': '复制会话 ID',
      'wb.task.copied': '已复制会话 ID',
      'wb.task.copyFailed': '复制会话 ID 失败',
      'wb.task.filterCaption': '任务状态',
      'wb.task.filterLabel': '按任务状态筛选任务',
      'wb.task.filter.all': '全部任务',
      'wb.task.filter.todo': '待办',
      'wb.task.filter.running': '进行中',
      'wb.task.filter.finished': '已结束',
      'wb.backToSpaces': '我的事项',
      'wb.backToDetail': '返回事项详情',
      'wb.detail.goal': '目标',
      'wb.detail.progress': '最新进展',
      'wb.detail.tabs': '事项内容',
      'wb.detail.tasks': '任务 {count}',
      'wb.detail.assets': '资料 {count}',
      'wb.detail.brief': '简报',
      'wb.detail.rename': '编辑事项',
      'wb.detail.renameLabel': '编辑事项：{name}',
      'wb.detail.tasksEmpty': '这个事项还没有任务',
      'wb.detail.tasksFilterEmpty': '没有符合这个状态的任务',
      'wb.detail.assetsEmpty': '这个事项还没有资料',
      'wb.detail.assetsFilterEmpty': '没有文档类资料',
      'wb.detail.assetsFilterLabel': '资料筛选',
      'wb.asset.all': '全部',
      'wb.asset.document': '文档',
      'wb.untitledSession': '未命名会话',
      'wb.status.todo': '待办',
      'wb.status.running': '进行中',
      'wb.status.awaitingConclusion': '等 Bunny 核对',
      'wb.status.completed': '已完成',
      'wb.status.closed': '已完成',
      'wb.status.stopped': '已停止',
      'wb.status.cancelled': '已取消',
      'wb.status.takenOver': '已接管',
      'wb.status.failed': '失败',
      'wb.status.interrupted': '已中断',
      'wb.time.justNow': '刚刚',
      'wb.time.minutes': '{count}分钟前',
      'wb.time.hours': '{count}小时前',
      'wb.time.yesterday': '昨天 {clock}',
      'wb.time.date': '{month}月{day}日 {clock}',
      'wb.openTask': '打开任务详情：{title}',
      'wb.openTaskSession': '打开任务会话：{title}',
      'wb.sidebarEntry': 'Bunny',
      'wb.task.menuDetail': '任务详情',
      'wb.task.quote': '引用到对话框',
      'wb.task.quoted': '已引用到对话框',
      'wb.task.quoteFailed': '引用到对话框失败',
      'wb.openAsset': '打开资料：{name}',
      'wb.asset.openFailed': '打开资料失败',
      'wb.linkPreview.title': '链接',
      'wb.linkPreview.openExternal': '在新窗口打开',
      'wb.linkPreview.hint': '若页面禁止内嵌显示，请点击右上角「在新窗口打开」。',
      'wb.linkPreview.empty': '未提供链接地址',
      'wb.tabsMenu.label': '全部标签',
      'wb.tabsMenu.untitled': '未命名标签',
      'wb.tabsMenu.empty': '暂无标签',
      'wb.tabsMenu.actions': '标签操作',
      'wb.tabsMenu.close': '关闭',
      'wb.tabsMenu.closeOthers': '关闭其他标签页',
      'wb.tabsMenu.closeRight': '关闭右侧标签页',
      'wb.modal.memoryTitle': '记忆账本',
      'wb.modal.remindersTitle': '定时提醒',
    }

    var en = {
      'workbench.panel': 'Bunny Workbench',
      'workbench.title': 'Bunny Workbench',
      'bunny.entry': 'Bunny',
      'bunny.entryTitle': 'Open Bunny main conversation',
      'bunny.openFailed': 'Failed to open Bunny main conversation: {error}',
      'task.back': 'Back to tasks',
      'workbench.subtitle': 'Spaces, briefs, tasks and activity',
      'workbench.summary': '{spaces} spaces · {tasks} tasks · {running} running',
      'workbench.updatedAt': 'Updated {time}',
      'workbench.refresh': 'Refresh',
      'workbench.loading': 'Loading…',
      'workbench.loadFailed': 'Failed to load: {error}',
      'workbench.retry': 'Retry',
      'workbench.noSpaces': 'No spaces yet',
      'workbench.noSpacesHint': 'In the Bunny main conversation (left sidebar), ask the coordinator to create a space, write context.md and dispatch a task; it will appear here.',
      'workbench.emptySpace': 'No tasks in this space',
      'workbench.emptySpaceHint': 'Use assignment_create with this space_id in the Bunny main conversation.',
      'space.listTitle': 'My spaces',
      'space.taskCount': '{count} tasks',
      'space.project': 'Project: {project}',
      'space.running': '{count} running',
      'space.awaiting': '{count} awaiting close',
      'space.foot': 'Maintained by the Bunny coordinator; live updates',
      'tab.tasks': 'Tasks',
      'tab.brief': 'Brief',
      'tab.activity': 'Activity',
      'tab.label': 'Space views',
      'task.roundShort': 'Round {round}',
      'task.selectHint': 'Select a task to view details',
      'task.selectHintDetail': 'Pick a task from the list to view its instruction, done criteria, reports, closure and deliverables.',
      'task.openSession': 'Open task session',
      'task.detailEyebrow': 'Task detail',
      'task.meta.space': 'Space',
      'task.meta.model': 'Model',
      'task.meta.round': 'Round',
      'task.meta.session': 'Task session',
      'task.meta.created': 'Created',
      'task.meta.updated': 'Updated',
      'task.noReports': 'No reports yet',
      'task.runningNote': 'The report is delivered to the coordinator as a new turn when the task finishes.',
      'section.instruction': 'Instruction',
      'section.doneWhen': 'Done when',
      'section.reports': 'Reports',
      'section.summary': 'Conclusion',
      'section.deliverables': 'Deliverables',
      'deliverable.empty': 'No deliverables recorded',
      'deliverable.emptyRunning': 'Deliverables are recorded by the coordinator when closing',
      'summary.closed': 'Closed by the coordinator.',
      'report.head': 'Round {round} · {status}',
      'report.status.completed': 'completed',
      'report.status.failed': 'failed',
      'report.pending': 'queued until the coordinator is online',
      'report.busyQueued': 'coordinator busy, queued',
      'report.busyQueuedDone': 'queued while busy, delivered',
      'report.empty': '(no text reply)',
      'brief.title': 'Space brief',
      'brief.source': 'context.md',
      'brief.updatedAt': 'context.md updated {time}',
      'brief.empty': '(empty)',
      'brief.untitled': 'Untitled section',
      'activity.title': 'Activity',
      'activity.empty': 'No activity for this space yet',
      'activity.emptyHint': 'Changes to spaces, briefs and tasks appear here.',
      'status.running': 'running',
      'status.completed': 'reported · awaiting close',
      'status.failed': 'failed',
      'status.closed': 'closed',
      'status.cancelled': 'cancelled',
      'status.interrupted': 'interrupted (restart)',
      'status.queued': 'queued',
      'status.verifying': 'verifying',
      'status.stopped': 'stopped',
      'status.taken_over': 'taken over',
      'section.checks': 'Machine checks',
      'section.review': 'Independent review',
      'section.rework': 'Rework / retry history',
      'section.evidence': 'Verification evidence',
      'section.openIssues': 'Open issues',
      'check.file_exists': 'File exists',
      'check.file_contains': 'File contains',
      'check.file_not_contains': 'File does not contain',
      'check.heading_contains': 'Heading contains',
      'check.passed': 'passed',
      'check.failed': 'failed',
      'verification.pending': 'pending',
      'verification.skipped': 'No machine checks',
      'verification.passed': 'all passed',
      'verification.failed': 'failed',
      'verification.error': 'error',
      'verification.count': '{passed}/{total} passed',
      'checks.none': 'No machine checks configured',
      'review.none': 'No independent review yet',
      'review.running': 'reviewing',
      'review.passed': 'review passed',
      'review.failed': 'review failed',
      'review.error': 'review error',
      'review.summary': 'Review summary',
      'review.evidence': 'Review evidence',
      'review.issues': 'Review issues',
      'review.openSession': 'Open review session',
      'review.history': '{count} earlier review(s)',
      'review.autoRework': 'auto-rework on fail',
      'rework.count': 'Rework {count}/{max}',
      'retry.count': 'Retry {count}/{max}',
      'rework.source.coordinator': 'Coordinator rework',
      'rework.source.auto_review': 'Auto rework from review',
      'rework.feedback': 'Rework feedback',
      'rework.empty': 'No rework or retry records',
      'summary.evidence': 'Verification evidence',
      'summary.openIssues': 'Open issues',
      'summary.noOpenIssues': 'No open issues',
      'summary.takenOver': 'Taken over by the coordinator; can be closed after verification.',
      'report.suppressed': 'not delivered (auto retry)',
      'report.suppressedReason': 'not delivered (stopped/taken over)',
      'space.queued': '{count} queued',
      'status.completed': 'reported · legacy',
      'status.failed': 'failed (legacy)',
      'status.interrupted': 'interrupted (legacy)',
      'task.checksShort': 'Checks {passed}/{total}',
      'task.reviewShort': 'Review {status}',
      'task.reworkShort': 'Rework {count}',
      'task.retryShort': 'Retry {count}',
      'task.meta.stopReason': 'Stop reason',
      'task.meta.failureType': 'Failure type',
      'task.meta.rework': 'Rework / retry',
      'failure.type': 'Failure type',
      'failure.empty_turn': 'Empty model turn',
      'failure.timeout': 'Timeout',
      'failure.model_error': 'Model/execution error',
      'hover.model': 'Model: {model}',
      'hover.session': 'Task session: {session}',
      'hover.reply': 'Latest report: {reply}',
      'hover.conclusion': 'Conclusion: {conclusion}',
      'hover.failureType': 'Failure type: {type}',
      'hover.error': 'Error: {error}',
      'meta.status': 'Status: {status}',
      'meta.model': 'Model: {model}',
      'meta.effort': 'effort={effort}',
      'meta.round': 'Round: {round}',
      'meta.session': 'Task session: {session}',
      'meta.space': 'Space: {space}',
      'section.title': 'Dispatched tasks',
      'action.openSession': 'Open task session',
      'common.copy': 'Copy',
      'common.copied': 'Copied',
      'common.footnotes': 'Footnotes',
      'common.noData': 'No data',
      'common.cancel': 'Cancel',
      'common.save': 'Save',
      'common.saving': 'Saving…',
      'common.close': 'Close',
      'workbench.newSpace': 'New space',
      'space.edit': 'Edit space',
      'brief.edit': 'Edit brief',
      'action.save': 'Save',
      'action.cancel': 'Cancel',
      'action.close': 'Close',
      'action.saving': 'Saving…',
      'action.failed': 'Action failed: {error}',
      'action.success': 'Done',
      'form.space.createTitle': 'New space',
      'form.space.editTitle': 'Edit space',
      'form.space.name': 'Name',
      'form.space.goal': 'Goal',
      'form.space.project': 'Project (optional)',
      'form.space.namePlaceholder': 'Space name',
      'form.space.goalPlaceholder': 'Overall goal of the space',
      'form.space.projectPlaceholder': 'Path, repository or project name',
      'form.space.required': 'Name and goal are required',
      'form.context.title': 'Edit context.md',
      'form.context.hint': 'Edit the complete Markdown document; saving writes the space context.md file.',
      'form.context.save': 'Save brief',
      'tab.memory': 'Memory',
      'tab.reminders': 'Reminders',
      'memory.emptyGroup': 'No entries in this category',
      'memory.empty': 'Memory ledger is empty',
      'memory.emptyHint': 'The coordinator records corrections, constraints and open questions with memory_add; they appear here live.',
      'memory.type.correction': 'Correction',
      'memory.type.constraint': 'Constraint',
      'memory.type.open_question': 'Open question',
      'memory.status.open': 'Open',
      'memory.status.closed': 'Closed',
      'memory.note': 'Note: {note}',
      'memory.closedAt': 'Closed {time}',
      'memory.closedNote': 'Close note: {note}',
      'memory.space': 'Space: {space}',
      'memory.global': 'Global',
      'memory.updatedAt': 'Updated {time}',
      'reminders.empty': 'No reminders or periodic tasks yet',
      'reminders.emptyHint': 'The coordinator uses schedule_create to set one-off reminders and periodic tasks; they wake the coordinator as a new turn.',
      'reminders.kind.one_off': 'One-off reminder',
      'reminders.kind.periodic': 'Periodic task',
      'reminders.status.scheduled': 'Scheduled',
      'reminders.status.done': 'Done',
      'reminders.status.cancelled': 'Cancelled',
      'reminders.status.paused': 'Paused',
      'reminders.next': 'Next run {time}',
      'reminders.due': 'First due {time}',
      'reminders.interval': 'Every {seconds}s',
      'reminders.fireCount': '{count} fire(s)',
      'reminders.lastFired': 'Last fired {time}',
      'reminders.lastDelivered': 'Last delivered {time}',
      'reminders.space': 'Space: {space}',
      'reminders.prompt': 'Trigger content',
      'section.reportFile': 'Task report file',
      'reportFile.exists': 'Written ({size} bytes)',
      'reportFile.missing': 'Report file missing',
      'reportFile.truncated': 'Content truncated',
      'reportFile.empty': '(report file is empty)',
      'deliverable.verified': 'File exists',
      'deliverable.missing': 'File missing',
      'deliverable.checkedAt': 'Checked {time}',
      'deliverable.size': '{size} bytes',
      'task.actionsTitle': 'Task actions',
      'action.task.stop': 'Stop',
      'action.task.cancel': 'Cancel task',
      'action.task.resume': 'Resume',
      'action.task.rework': 'Rework',
      'action.task.complete': 'Mark complete',
      'action.task.reworkLabel': 'Rework feedback (required)',
      'action.task.reworkPlaceholder': 'Describe what the task session should fix',
      'action.task.reworkRequired': 'Rework feedback is required',
      'action.task.busy': 'Working…',
      'action.task.done': 'Action done',
      'settings.trigger': 'Bunny Settings',
      'settings.title': 'Bunny Settings',
      'settings.loading': 'Loading model settings…',
      'settings.loadFailed': 'Failed to load model settings: {error}',
      'settings.retry': 'Retry',
      'settings.sectionModels': 'Models',
      'settings.main.title': 'Bunny assistant model',
      'settings.main.desc': 'The model Bunny itself talks with (main model)',
      'settings.main.syncHint': 'Changes apply to subsequent turns of the Bunny main conversation; the main composer only shows the current assistant model — change it here.',
      'settings.main.followDefault': 'Following the default: {model}',
      'settings.task.title': 'Task model',
      'settings.task.desc': 'The model dispatched tasks run on',
      'settings.task.syncHint': 'Changes apply to new tasks and to existing tasks that resume, rework, or recover.',
      'settings.task.followDefault': 'Following the default: {model}',
      'settings.task.savedHint': 'Customized (default: {model})',
      'settings.task.reset': 'Reset to default',
      'settings.model': 'Model',
      'settings.effort': 'Reasoning effort',
      'settings.selectModel': 'Select a model',
      'settings.selectModelRequired': 'Select an available model',
      'settings.effort.providerDefault': 'Provider default',
      'settings.effort.none': 'No reasoning levels for this model',
      'settings.save': 'Save',
      'settings.saving': 'Saving…',
      'settings.cancel': 'Cancel',
      'settings.close': 'Close',
      'settings.saveFailed': 'Save failed: {error}',
      'model.unknown': 'Unknown model',
      'model.badge.tooltip': 'Assistant model: {main}\nTask model: {task}',
      'taskModel.selectLabel': 'Select model, current {model}, reasoning effort {effort}',
      'taskModel.selectLabelNoEffort': 'Select model, current {model}',
      'taskModel.saveFailed': 'Failed to set task session model: {error}',
      'wb.mySpaces': 'My spaces',
      'wb.more': 'More',
      'wb.memory': 'Memory ledger',
      'wb.reminders': 'Reminders',
      'wb.searchLabel': 'Search spaces',
      'wb.searchClear': 'Clear search',
      'wb.activity': 'Activity',
      'wb.activityCount': '{count} activity entries',
      'wb.activityEmpty': 'No activity yet',
      'wb.group.assets': 'Assets',
      'wb.group.running': 'In progress',
      'wb.group.todo': 'To do',
      'wb.group.finished': 'Finished · {count}',
      'wb.group.all': 'All',
      'wb.spaceEmpty': 'No tasks or assets in this space yet',
      'wb.spacesEmptyTitle': 'No spaces yet',
      'wb.spacesEmptyHint': 'Create one with + in the top right; tasks dispatched by Bunny will be filed under it.',
      'wb.searchEmptyTitle': 'No matching spaces',
      'wb.searchEmptyHint': 'Try another keyword.',
      'wb.loadingSpaces': 'Loading spaces…',
      'wb.space.menu': 'More actions for {name}',
      'wb.space.pin': 'Pin',
      'wb.space.unpin': 'Unpin',
      'wb.space.detail': 'Details',
      'wb.task.menu': 'More actions for {title}',
      'wb.task.openSession': 'Open task session',
      'wb.task.copySessionId': 'Copy session ID',
      'wb.task.copied': 'Session ID copied',
      'wb.task.copyFailed': 'Failed to copy session ID',
      'wb.task.filterCaption': 'Task status',
      'wb.task.filterLabel': 'Filter tasks by status',
      'wb.task.filter.all': 'All tasks',
      'wb.task.filter.todo': 'To do',
      'wb.task.filter.running': 'In progress',
      'wb.task.filter.finished': 'Finished',
      'wb.backToSpaces': 'My spaces',
      'wb.backToDetail': 'Back to space',
      'wb.detail.goal': 'Goal',
      'wb.detail.progress': 'Latest progress',
      'wb.detail.tabs': 'Space content',
      'wb.detail.tasks': 'Tasks {count}',
      'wb.detail.assets': 'Assets {count}',
      'wb.detail.brief': 'Brief',
      'wb.detail.rename': 'Edit space',
      'wb.detail.renameLabel': 'Edit space: {name}',
      'wb.detail.tasksEmpty': 'No tasks in this space yet',
      'wb.detail.tasksFilterEmpty': 'No tasks match this status',
      'wb.detail.assetsEmpty': 'No assets in this space yet',
      'wb.detail.assetsFilterEmpty': 'No document assets',
      'wb.detail.assetsFilterLabel': 'Asset filters',
      'wb.asset.all': 'All',
      'wb.asset.document': 'Documents',
      'wb.untitledSession': 'Untitled session',
      'wb.status.todo': 'To do',
      'wb.status.running': 'In progress',
      'wb.status.awaitingConclusion': 'Awaiting Bunny check',
      'wb.status.completed': 'Completed',
      'wb.status.closed': 'Completed',
      'wb.status.stopped': 'Stopped',
      'wb.status.cancelled': 'Cancelled',
      'wb.status.takenOver': 'Taken over',
      'wb.status.failed': 'Failed',
      'wb.status.interrupted': 'Interrupted',
      'wb.time.justNow': 'Just now',
      'wb.time.minutes': '{count} min ago',
      'wb.time.hours': '{count} hr ago',
      'wb.time.yesterday': 'Yesterday {clock}',
      'wb.time.date': '{month}/{day} {clock}',
      'wb.openTask': 'Open task details: {title}',
      'wb.openTaskSession': 'Open task session: {title}',
      'wb.sidebarEntry': 'Bunny',
      'wb.task.menuDetail': 'Task details',
      'wb.task.quote': 'Quote to composer',
      'wb.task.quoted': 'Quoted to composer',
      'wb.task.quoteFailed': 'Failed to quote to composer',
      'wb.openAsset': 'Open asset: {name}',
      'wb.asset.openFailed': 'Failed to open asset',
      'wb.linkPreview.title': 'Link',
      'wb.linkPreview.openExternal': 'Open in new window',
      'wb.linkPreview.hint': 'If the page refuses to be embedded, use “Open in new window”.',
      'wb.linkPreview.empty': 'No link address',
      'wb.tabsMenu.label': 'All tabs',
      'wb.tabsMenu.untitled': 'Untitled tab',
      'wb.tabsMenu.empty': 'No tabs',
      'wb.tabsMenu.actions': 'Tab actions',
      'wb.tabsMenu.close': 'Close',
      'wb.tabsMenu.closeOthers': 'Close Other Tabs',
      'wb.tabsMenu.closeRight': 'Close Tabs to the Right',
      'wb.modal.memoryTitle': 'Memory ledger',
      'wb.modal.remindersTitle': 'Reminders',
    }

    var inject = ['slots', 'locale', 'sessions', 'sidebarRight', 'sidebarRightTabs', 'uiWorkspace', 'layout']

    function statusLabel(status, t) {
      switch (status) {
        case 'queued': return t('status.queued')
        case 'running': return t('status.running')
        case 'verifying': return t('status.verifying')
        case 'closed': return t('status.closed')
        case 'stopped': return t('status.stopped')
        case 'cancelled': return t('status.cancelled')
        case 'taken_over': return t('status.taken_over')
        case 'completed': return t('status.completed')
        case 'failed': return t('status.failed')
        case 'interrupted': return t('status.interrupted')
        default: return String(status || '')
      }
    }

    function statusTone(status) {
      switch (status) {
        case 'running': return 'info'
        case 'verifying': return 'warning'
        case 'closed': return 'success'
        case 'stopped': return 'danger'
        case 'failed': return 'danger'
        case 'taken_over': return 'info'
        case 'cancelled': return 'neutral'
        case 'queued': return 'neutral'
        case 'completed': return 'warning'
        case 'interrupted': return 'danger'
        default: return 'outline'
      }
    }

    function statusDot(status) {
      switch (status) {
        case 'running': return 'ongoing'
        case 'queued': return 'idle'
        case 'verifying': return 'warning'
        case 'closed': return 'done'
        case 'stopped': return 'error'
        case 'failed': return 'error'
        case 'interrupted': return 'error'
        case 'taken_over': return 'warning'
        case 'completed': return 'warning'
        default: return 'idle'
      }
    }

    function reportStatusLabel(status, t) {
      if (status === 'completed') return t('report.status.completed')
      if (status === 'failed') return t('report.status.failed')
      return statusLabel(status, t)
    }

    function failureTypeLabel(type, t) {
      switch (type) {
        case 'empty_turn': return t('failure.empty_turn')
        case 'timeout': return t('failure.timeout')
        case 'model_error': return t('failure.model_error')
        default: return String(type || '')
      }
    }

    function reportErrorText(report, t) {
      if (!report) return ''
      var label = report.failureType ? failureTypeLabel(report.failureType, t) : ''
      var error = report.error ? String(report.error) : ''
      if (label && error) return t('failure.type') + '：' + label + ' · ' + error
      if (label) return t('failure.type') + '：' + label
      return error
    }

    function activityStatus(status) {
      switch (status) {
        case 'running': return 'running'
        case 'queued': return 'inactive'
        case 'verifying': return 'running'
        case 'closed': return 'done'
        case 'completed': return 'done'
        case 'stopped': return 'failed'
        case 'failed': return 'failed'
        case 'cancelled': return 'canceled'
        case 'interrupted': return 'canceled'
        default: return 'inactive'
      }
    }

    function activityDot(type) {
      switch (type) {
        case 'task.closed':
        case 'review.completed':
        case 'space.updated':
          return 'done'
        case 'task.verification':
        case 'task.reported':
        case 'task.empty_turn':
          return 'warning'
        case 'task.failed':
        case 'task.interrupted':
        case 'task.stopped':
        case 'task.timeout':
        case 'review.error':
          return 'error'
        case 'task.created':
        case 'task.started':
        case 'task.queued':
        case 'task.sent':
        case 'task.retry':
        case 'task.rework':
        case 'task.resumed':
        case 'task.recovering':
        case 'task.taken_over':
        case 'task.session_replaced':
        case 'review.started':
          return 'ongoing'
        case 'context.updated':
          return 'done'
        default:
          return 'idle'
      }
    }

    function oneLine(value, max) {
      var text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim()
      if (text.length <= max) return text
      return text.slice(0, max - 1) + '…'
    }

    function formatTime(ms) {
      if (!Number.isFinite(ms)) return ''
      try {
        var date = new Date(ms)
        var now = new Date()
        var sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
        if (sameDay) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
        return date.toLocaleString([], { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      } catch (err) {
        return ''
      }
    }

    function StatusTag(props) {
      return h(P.Tag, { tone: statusTone(props.status) }, statusLabel(props.status, props.t))
    }

    function Markdown(props) {
      return h('div', { className: 'dshDsp_markdown' },
        h(P.MarkdownText, {
          text: String(props.text || ''),
          labels: props.labels,
          variant: 'compact',
        }),
      )
    }

    function EmptyState(props) {
      return h('div', { className: 'dshDsp_empty' },
        h('div', { className: 'dshDsp_emptyIcon' }, props.icon || null),
        h('p', { className: 'dshDsp_emptyTitle' }, props.title || ''),
        props.hint ? h('p', { className: 'dshDsp_emptyHint' }, props.hint) : null,
      )
    }

    function verificationOf(task) {
      var ver = task && task.verification
      if (!ver || typeof ver !== 'object') {
        return { status: 'pending', checks: [], total: 0, passed: 0, failed: 0, checkedAt: null, review: null, reviewHistory: [], manual: null }
      }
      return {
        status: ver.status || 'pending',
        checks: Array.isArray(ver.checks) ? ver.checks : [],
        total: Number(ver.total) || 0,
        passed: Number(ver.passed) || 0,
        failed: Number(ver.failed) || 0,
        checkedAt: ver.checkedAt || null,
        review: ver.review || null,
        reviewHistory: Array.isArray(ver.reviewHistory) ? ver.reviewHistory : [],
        manual: ver.manual && typeof ver.manual === 'object' ? ver.manual : null,
      }
    }

    function latestReviewOf(ver) {
      if (ver && ver.review) return ver.review
      var history = ver && Array.isArray(ver.reviewHistory) ? ver.reviewHistory : EMPTY
      return history.length > 0 ? history[history.length - 1] : null
    }

    function checkTypeLabel(type, t) {
      var key = 'check.' + String(type || '')
      var label = t(key)
      return label && label !== key ? label : String(type || '')
    }

    function checkTone(status) {
      return status === 'passed' ? 'success' : 'danger'
    }

    function checkDot(status) {
      return status === 'passed' ? 'done' : 'error'
    }

    function verificationLabel(status, t) {
      switch (status) {
        case 'passed': return t('verification.passed')
        case 'failed': return t('verification.failed')
        case 'error': return t('verification.error')
        case 'skipped': return t('verification.skipped')
        default: return t('verification.pending')
      }
    }

    function verificationTone(status) {
      switch (status) {
        case 'passed': return 'success'
        case 'failed':
        case 'error': return 'danger'
        default: return 'neutral'
      }
    }

    function reviewStatusLabel(status, t) {
      switch (status) {
        case 'running': return t('review.running')
        case 'passed': return t('review.passed')
        case 'failed': return t('review.failed')
        case 'error': return t('review.error')
        default: return String(status || '')
      }
    }

    function reviewTone(status) {
      switch (status) {
        case 'passed': return 'success'
        case 'failed':
        case 'error': return 'danger'
        case 'running': return 'warning'
        default: return 'neutral'
      }
    }

    function reviewDot(status) {
      switch (status) {
        case 'passed': return 'done'
        case 'failed':
        case 'error': return 'error'
        case 'running': return 'ongoing'
        default: return 'idle'
      }
    }

    function reportDeliveryLabel(report, t) {
      if (!report) return ''
      if (report.suppressed) return t(report.autoRetry ? 'report.suppressed' : 'report.suppressedReason')
      if (report.delivered === false && report.queuedWhileBusy) return t('report.busyQueued')
      if (report.delivered === false) return t('report.pending')
      if (report.queuedWhileBusy) return t('report.busyQueuedDone')
      return ''
    }

    function CheckList(props) {
      var checks = props.checks || EMPTY
      var t = props.t
      if (checks.length === 0) {
        return h('p', { className: 'dshDsp_note' }, t('checks.none'))
      }
      return h('div', { 'data-dispatch-checks': 'true' },
        checks.map(function (check, index) {
          var valueText = check.path || ''
          if (check.value) valueText += ' @ ' + JSON.stringify(check.value)
          return h('div', {
            key: 'check-' + index,
            className: 'dshDsp_checkRow',
            'data-dispatch-check-index': String(index),
            'data-check-status': check.status || 'failed',
            'data-check-type': check.type || '',
          },
            h('span', { className: 'dshDsp_checkDot' }, h(P.StateDot, { state: checkDot(check.status), size: 10 })),
            h('div', { className: 'dshDsp_checkMain' },
              h('div', { className: 'dshDsp_checkTitle' },
                h('span', null, check.label || checkTypeLabel(check.type, t)),
                h(P.Tag, { tone: checkTone(check.status) }, check.status === 'passed' ? t('check.passed') : t('check.failed')),
                h('span', { className: 'dshDsp_checkType' }, String(check.type || '')),
              ),
              valueText ? h('div', { className: 'dshDsp_checkValue' }, valueText) : null,
              check.detail ? h('div', { className: 'dshDsp_checkDetail' }, check.detail) : null,
            ),
          )
        }),
      )
    }

    function ReviewBlock(props) {
      var review = props.review
      var ver = props.ver
      var t = props.t
      var openSession = props.openSession
      if (!review) return null
      var history = ver && Array.isArray(ver.reviewHistory) ? ver.reviewHistory : EMPTY
      var headMeta = []
      if (review.round) headMeta.push(t('task.roundShort', { round: review.round }))
      if (review.startedAt) headMeta.push(formatTime(review.startedAt))
      if (review.autoRework) headMeta.push(t('review.autoRework'))
      if (review.model) headMeta.push(review.model)
      var children = [
        h('div', { key: 'head', className: 'dshDsp_reviewHead' },
          h('span', { className: 'dshDsp_checkDot' }, h(P.StateDot, { state: reviewDot(review.status), size: 10 })),
          h('span', null, reviewStatusLabel(review.status, t)),
          h(P.Tag, { tone: reviewTone(review.status) }, reviewStatusLabel(review.status, t)),
        ),
        h('div', { key: 'meta', className: 'dshDsp_reviewHeadMeta' }, headMeta.join(' · ')),
      ]
      if (history.length > 0) {
        children.push(h('div', { key: 'history', className: 'dshDsp_reviewHeadMeta' }, t('review.history', { count: history.length })))
      }
      if (review.summary) {
        children.push(h('div', { key: 'summary', className: 'dshDsp_subBlock' },
          h('span', { className: 'dshDsp_subTitle' }, t('review.summary')),
          h('p', { className: 'dshDsp_bodyText' }, review.summary),
        ))
      }
      if (review.evidence && review.evidence.length > 0) {
        children.push(h('div', { key: 'evidence', className: 'dshDsp_subBlock', 'data-dispatch-review-evidence': 'true' },
          h('span', { className: 'dshDsp_subTitle' }, t('review.evidence')),
          h('ul', { className: 'dshDsp_list' }, review.evidence.map(function (item, index) {
            return h('li', { key: 're-' + index }, item)
          })),
        ))
      }
      if (review.issues && review.issues.length > 0) {
        children.push(h('div', { key: 'issues', className: 'dshDsp_subBlock', 'data-dispatch-review-issues': 'true' },
          h('span', { className: 'dshDsp_subTitle' }, t('review.issues')),
          h('ul', { className: 'dshDsp_issueList' }, review.issues.map(function (item, index) {
            return h('li', { key: 'ri-' + index }, item)
          })),
        ))
      }
      if (review.error) {
        children.push(h('p', { key: 'error', className: 'dshDsp_error' }, review.error))
      }
      if (review.reviewSessionId) {
        children.push(h('div', { key: 'action', className: 'dshDsp_actions' },
          h('button', {
            type: 'button',
            className: 'dshDsp_buttonLegacy',
            'data-dispatch-open-review-session': review.reviewSessionId,
            onClick: function () { openSession(review.reviewSessionId) },
          }, t('review.openSession')),
        ))
      }
      return h('div', { className: 'dshDsp_reviewBox', 'data-dispatch-review': review.reviewId || '', 'data-review-status': review.status || '' }, children)
    }

    function memoryTypeLabel(type, t) {
      var key = 'memory.type.' + String(type || '')
      var label = t(key)
      return label && label !== key ? label : String(type || '')
    }

    function memoryTypeTone(type) {
      if (type === 'correction') return 'warning'
      if (type === 'constraint') return 'info'
      return 'neutral'
    }

    function reminderKindLabel(kind, t) {
      return kind === 'periodic' ? t('reminders.kind.periodic') : t('reminders.kind.one_off')
    }

    function reminderStatusLabel(status, t) {
      var key = 'reminders.status.' + String(status || '')
      var label = t(key)
      return label && label !== key ? label : String(status || '')
    }

    function reminderStatusTone(status) {
      if (status === 'scheduled') return 'info'
      if (status === 'done') return 'success'
      if (status === 'paused') return 'warning'
      return 'neutral'
    }

    function reminderDot(status) {
      if (status === 'scheduled') return 'ongoing'
      if (status === 'done') return 'done'
      if (status === 'paused') return 'warning'
      return 'idle'
    }

    function SpaceModal(props) {
      var t = props.t
      var open = props.open
      var mode = props.mode || 'create'
      var initial = props.initial || {}
      var onClose = props.onClose
      var onSubmit = props.onSubmit
      var nameState = React.useState('')
      var name = nameState[0]
      var setName = nameState[1]
      var goalState = React.useState('')
      var goal = goalState[0]
      var setGoal = goalState[1]
      var projectState = React.useState('')
      var project = projectState[0]
      var setProject = projectState[1]
      var errorState = React.useState('')
      var error = errorState[0]
      var setError = errorState[1]
      var busyState = React.useState(false)
      var busy = busyState[0]
      var setBusy = busyState[1]

      React.useEffect(function () {
        if (!open) return
        setName(initial.name || '')
        setGoal(initial.goal || '')
        setProject(initial.project || '')
        setError('')
        setBusy(false)
      }, [open, mode, initial.name, initial.goal, initial.project])

      var submit = function (event) {
        if (event && event.preventDefault) event.preventDefault()
        if (busy) return
        if (!name.trim() || !goal.trim()) {
          setError(t('form.space.required'))
          return
        }
        setBusy(true)
        setError('')
        Promise.resolve()
          .then(function () {
            return onSubmit({ name: name.trim(), goal: goal.trim(), project: project.trim() })
          })
          .then(function () {
            setBusy(false)
            onClose()
          })
          .catch(function (err) {
            setBusy(false)
            setError(String(err && err.message ? err.message : err))
          })
      }

      var footer = h('div', { className: 'dshDsp_modalFooter' },
        h(P.Button, {
          variant: 'outline',
          size: 'sm',
          disabled: busy,
          onClick: onClose,
        }, t('action.cancel')),
        h(P.Button, {
          variant: 'primary',
          size: 'sm',
          disabled: busy,
          'data-dispatch-submit-space': 'true',
          onClick: submit,
        }, busy ? t('action.saving') : t('action.save')),
      )

      return h(P.Modal, {
        open: open,
        onClose: onClose,
        title: mode === 'edit' ? t('form.space.editTitle') : t('form.space.createTitle'),
        closeLabel: t('action.close'),
        footer: footer,
      }, h('form', {
        className: 'dshDsp_formContent',
        'data-dispatch-space-form': mode,
        onSubmit: submit,
      },
        h('label', { className: 'dshDsp_field' },
          h('span', { className: 'dshDsp_fieldLabel' }, t('form.space.name')),
          h(P.Input, {
            className: 'dshDsp_input',
            'data-dispatch-space-input': 'name',
            value: name,
            placeholder: t('form.space.namePlaceholder'),
            onChange: function (event) { setName(event.target.value) },
          }),
        ),
        h('label', { className: 'dshDsp_field' },
          h('span', { className: 'dshDsp_fieldLabel' }, t('form.space.goal')),
          h(P.Input, {
            className: 'dshDsp_input',
            'data-dispatch-space-input': 'goal',
            value: goal,
            placeholder: t('form.space.goalPlaceholder'),
            onChange: function (event) { setGoal(event.target.value) },
          }),
        ),
        h('label', { className: 'dshDsp_field' },
          h('span', { className: 'dshDsp_fieldLabel' }, t('form.space.project')),
          h(P.Input, {
            className: 'dshDsp_input',
            'data-dispatch-space-input': 'project',
            value: project,
            placeholder: t('form.space.projectPlaceholder'),
            onChange: function (event) { setProject(event.target.value) },
          }),
        ),
        error ? h('p', { className: 'dshDsp_formError', 'data-dispatch-form-error': 'true' }, error) : null,
      ))
    }

    function ContextModal(props) {
      var t = props.t
      var open = props.open
      var space = props.space
      var onClose = props.onClose
      var onSubmit = props.onSubmit
      var contentState = React.useState('')
      var content = contentState[0]
      var setContent = contentState[1]
      var errorState = React.useState('')
      var error = errorState[0]
      var setError = errorState[1]
      var busyState = React.useState(false)
      var busy = busyState[0]
      var setBusy = busyState[1]
      var spaceId = space ? space.id : ''

      React.useEffect(function () {
        if (!open) return
        setContent((space && space.contextContent) || '')
        setError('')
        setBusy(false)
      }, [open, spaceId])

      var submit = function () {
        if (busy) return
        setBusy(true)
        setError('')
        Promise.resolve()
          .then(function () { return onSubmit(content) })
          .then(function () {
            setBusy(false)
            onClose()
          })
          .catch(function (err) {
            setBusy(false)
            setError(String(err && err.message ? err.message : err))
          })
      }

      var footer = h('div', { className: 'dshDsp_modalFooter' },
        h(P.Button, {
          variant: 'outline',
          size: 'sm',
          disabled: busy,
          onClick: onClose,
        }, t('action.cancel')),
        h(P.Button, {
          variant: 'primary',
          size: 'sm',
          disabled: busy,
          'data-dispatch-save-context': 'true',
          onClick: submit,
        }, busy ? t('action.saving') : t('form.context.save')),
      )

      return h(P.Modal, {
        open: open,
        onClose: onClose,
        title: t('form.context.title'),
        description: t('form.context.hint'),
        closeLabel: t('action.close'),
        footer: footer,
      }, h('div', { className: 'dshDsp_formContent', 'data-dispatch-context-form': 'true' },
        h('textarea', {
          className: 'dshDsp_textarea',
          'data-dispatch-context-input': 'true',
          value: content,
          onChange: function (event) { setContent(event.target.value) },
        }),
        error ? h('p', { className: 'dshDsp_formError', 'data-dispatch-form-error': 'true' }, error) : null,
      ))
    }

    function modelKeyOf(provider, model) {
      return String(provider || '') + '::' + String(model || '')
    }

    function findModelByKey(catalog, key) {
      if (!key) return null
      var groups = catalog && Array.isArray(catalog.groups) ? catalog.groups : EMPTY
      for (var i = 0; i < groups.length; i++) {
        var group = groups[i]
        var models = group && Array.isArray(group.models) ? group.models : EMPTY
        for (var j = 0; j < models.length; j++) {
          if (modelKeyOf(group.id, models[j].id) === key) return { group: group, model: models[j] }
        }
      }
      return null
    }

    function findModelBySelection(catalog, selection) {
      if (!selection) return null
      return findModelByKey(catalog, modelKeyOf(selection.provider, selection.model))
    }

    function effortsOfEntry(entry) {
      if (!entry || !entry.model || !entry.model.reasoning || !Array.isArray(entry.model.reasoning.efforts)) return EMPTY
      return entry.model.reasoning.efforts
    }

    function defaultEffortOfEntry(entry) {
      var efforts = effortsOfEntry(entry)
      if (efforts.length === 0) return ''
      var reasoning = entry.model.reasoning || {}
      var fallback = reasoning.defaultEffort
      if (fallback === undefined || fallback === null || String(fallback) === '') return ''
      for (var i = 0; i < efforts.length; i++) {
        if (efforts[i].id === fallback) return String(fallback)
      }
      return ''
    }

    function normalizeDraftForSelection(catalog, selection) {
      var entry = findModelBySelection(catalog, selection)
      if (!entry) return { key: '', effort: '' }
      var efforts = effortsOfEntry(entry)
      var effort = selection && selection.reasoningEffort ? String(selection.reasoningEffort) : ''
      if (effort) {
        var valid = false
        for (var i = 0; i < efforts.length; i++) {
          if (efforts[i].id === effort) { valid = true; break }
        }
        if (!valid) effort = ''
      }
      if (!effort) effort = defaultEffortOfEntry(entry)
      return { key: modelKeyOf(entry.group.id, entry.model.id), effort: effort }
    }

    function selectionFromDraft(catalog, key, effort) {
      var entry = findModelByKey(catalog, key)
      if (!entry) return null
      var normalizedEffort = effort || ''
      var efforts = effortsOfEntry(entry)
      if (normalizedEffort) {
        var valid = false
        for (var i = 0; i < efforts.length; i++) {
          if (efforts[i].id === normalizedEffort) { valid = true; break }
        }
        if (!valid) normalizedEffort = ''
      }
      return { provider: entry.group.id, model: entry.model.id, reasoningEffort: normalizedEffort }
    }

    function selectionParts(catalog, selection) {
      if (!selection) return { modelName: '', effortName: '', display: '' }
      var entry = findModelBySelection(catalog, selection)
      var modelName = entry ? entry.model.name : (selection.model || selection.provider || '')
      var effort = selection.reasoningEffort ? String(selection.reasoningEffort) : ''
      if (!effort && entry && entry.model.reasoning && entry.model.reasoning.defaultEffort) {
        effort = String(entry.model.reasoning.defaultEffort)
      }
      var effortName = ''
      if (effort) {
        var efforts = effortsOfEntry(entry)
        for (var i = 0; i < efforts.length; i++) {
          if (efforts[i].id === effort) { effortName = efforts[i].name || effort; break }
        }
        if (!effortName) effortName = effort
      }
      return { modelName: modelName, effortName: effortName, display: effortName ? modelName + ' · ' + effortName : modelName }
    }

    function selectionDisplay(catalog, selection) {
      return selectionParts(catalog, selection).display
    }

    function selectionForModelPick(catalog, key, current) {
      var entry = findModelByKey(catalog, key)
      if (!entry) return null
      var same = current && current.provider === entry.group.id && current.model === entry.model.id
      var effort = same && current.reasoningEffort ? String(current.reasoningEffort) : defaultEffortOfEntry(entry)
      var out = { provider: entry.group.id, model: entry.model.id }
      if (effort) out.reasoningEffort = effort
      return out
    }

    function rawClientService(service) {
      if (!service || typeof service !== 'object') return service
      try {
        var original = service[Symbol.for('cordis.original')]
        if (original && typeof original === 'object') return original
      } catch (err) {}
      return service
    }

    function patchClientMethod(target, name, replacement) {
      if (!target || typeof target !== 'object') return function () {}
      var hadOwn = Object.prototype.hasOwnProperty.call(target, name)
      var ownDesc = hadOwn ? Object.getOwnPropertyDescriptor(target, name) : undefined
      try {
        target[name] = replacement
      } catch (err) {
        return function () {}
      }
      return function () {
        try {
          if (hadOwn && ownDesc) Object.defineProperty(target, name, ownDesc)
          else delete target[name]
        } catch (err) {}
      }
    }

    function guardSidebarRight(service) {
      var raw = rawClientService(service)
      if (!raw || typeof raw !== 'object' || raw.__dispatchTabGuarded) return function () {}
      raw.__dispatchTabGuarded = true
      var cleanups = []

      function isWorkbenchTab(sessionId, tabId) {
        try {
          var tabs = typeof raw.tabsIn === 'function' ? raw.tabsIn(sessionId) : []
          for (var i = 0; i < tabs.length; i++) {
            if (tabs[i] && tabs[i].id === tabId) return tabs[i].kind === BUNNY_TAB_KIND
          }
        } catch (err) {}
        return false
      }

      var originalCloseIn = raw.closeIn
      if (typeof originalCloseIn === 'function') {
        cleanups.push(patchClientMethod(raw, 'closeIn', function (sessionId, tabId) {
          try {
            if (isWorkbenchTab(sessionId, tabId)) return
          } catch (err) {}
          return originalCloseIn.call(raw, sessionId, tabId)
        }))
      }
      var originalClose = raw.close
      if (typeof originalClose === 'function') {
        cleanups.push(patchClientMethod(raw, 'close', function (tabId) {
          try {
            var sid = raw.mounted && typeof raw.mounted.getSnapshot === 'function' ? raw.mounted.getSnapshot() : null
            if (sid && isWorkbenchTab(sid, tabId)) return
          } catch (err) {}
          return originalClose.call(raw, tabId)
        }))
      }
      var originalCloseTarget = raw.closeTarget
      if (typeof originalCloseTarget === 'function') {
        cleanups.push(patchClientMethod(raw, 'closeTarget', function (target) {
          try {
            if (target && target.tabId && target.sessionId && isWorkbenchTab(target.sessionId, target.tabId)) return 'unavailable'
          } catch (err) {}
          return originalCloseTarget.call(raw, target)
        }))
      }
      var originalMenuTabs = raw.menuTabs
      if (typeof originalMenuTabs === 'function') {
        cleanups.push(patchClientMethod(raw, 'menuTabs', function (sessionId, paneId, tabId) {
          var out = originalMenuTabs.call(raw, sessionId, paneId, tabId)
          try {
            if (!out) return out
            var wbIds = {}
            var tabs = typeof raw.tabsIn === 'function' ? raw.tabsIn(sessionId) : []
            for (var i = 0; i < tabs.length; i++) {
              if (tabs[i] && tabs[i].kind === BUNNY_TAB_KIND) wbIds[tabs[i].id] = true
            }
            var keep = function (id) { return !wbIds[id] }
            return {
              close: !wbIds[tabId] && out.close !== false,
              all: Array.isArray(out.all) ? out.all.filter(keep) : [],
              right: Array.isArray(out.right) ? out.right.filter(keep) : [],
            }
          } catch (err) {
            return out
          }
        }))
      }
      return function () {
        raw.__dispatchTabGuarded = false
        for (var i = 0; i < cleanups.length; i++) {
          try { cleanups[i]() } catch (err) {}
        }
      }
    }

    var modelInfoState = {
      snapshot: {
        loaded: false, loading: false, error: '', bunnySessionId: null, main: null, task: null,
        catalog: { groups: [] }, taskSessions: {}, taskSessionModels: {},
      },
      listeners: new Set(),
      inflight: null,
      lastRefreshAt: 0,
    }

    function emitModelInfo() {
      var listeners = Array.from(modelInfoState.listeners)
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i]() } catch (err) { console.error('[dsh-plugin-dispatch] model info listener failed', err) }
      }
    }

    function applyTaskSessionOverride(sessionId, selection) {
      if (!sessionId || !selection) return
      var snap = modelInfoState.snapshot
      var next = Object.assign({}, snap.taskSessionModels || {})
      next[sessionId] = {
        provider: selection.provider,
        model: selection.model,
        reasoningEffort: selection.reasoningEffort || '',
      }
      modelInfoState.snapshot = Object.assign({}, snap, { taskSessionModels: next })
      emitModelInfo()
    }

    function refreshModelInfo(force) {
      if (modelInfoState.inflight) return modelInfoState.inflight
      var now = Date.now()
      if (!force && modelInfoState.snapshot.loaded && now - modelInfoState.lastRefreshAt < 800) {
        return Promise.resolve(modelInfoState.snapshot)
      }
      if (!modelInfoState.snapshot.loading) {
        modelInfoState.snapshot = Object.assign({}, modelInfoState.snapshot, { loading: true })
        emitModelInfo()
      }
      var promise = fetch(API_SETTINGS, { credentials: 'same-origin', headers: { accept: 'application/json' } })
        .then(function (response) {
          return response.json()
            .catch(function () { return { ok: false, error: 'HTTP ' + response.status } })
            .then(function (payload) {
              if (!response.ok || !payload || payload.ok !== true) {
                throw new Error((payload && payload.error) || ('HTTP ' + response.status))
              }
              return payload
            })
        })
        .then(function (payload) {
          modelInfoState.snapshot = {
            loaded: true,
            loading: false,
            error: '',
            bunnySessionId: payload.bunnySessionId ? String(payload.bunnySessionId) : null,
            main: payload.main || null,
            task: payload.task || null,
            catalog: payload.catalog || { groups: [] },
            taskSessions: payload.taskSessions && typeof payload.taskSessions === 'object' ? payload.taskSessions : {},
            taskSessionModels: payload.taskSessionModels && typeof payload.taskSessionModels === 'object' ? payload.taskSessionModels : {},
          }
          modelInfoState.lastRefreshAt = Date.now()
          emitModelInfo()
          return modelInfoState.snapshot
        })
        .catch(function (err) {
          modelInfoState.snapshot = Object.assign({}, modelInfoState.snapshot, {
            loading: false,
            error: String(err && err.message ? err.message : err),
          })
          emitModelInfo()
          return modelInfoState.snapshot
        })
      modelInfoState.inflight = promise
      promise.then(function () {
        if (modelInfoState.inflight === promise) modelInfoState.inflight = null
      })
      return promise
    }

    function useModelInfo() {
      var state = React.useState(function () { return modelInfoState.snapshot })
      var setSnapshot = state[1]
      React.useEffect(function () {
        var alive = true
        var listener = function () { if (alive) setSnapshot(modelInfoState.snapshot) }
        modelInfoState.listeners.add(listener)
        listener()
        if (!modelInfoState.snapshot.loaded && !modelInfoState.inflight) refreshModelInfo(true)
        return function () {
          alive = false
          modelInfoState.listeners.delete(listener)
        }
      }, [])
      return state[0]
    }

    var taskTitleState = {
      snapshot: { loaded: false, titles: {} },
      listeners: new Set(),
      inflight: null,
      lastRefreshAt: 0,
      lastAttemptAt: 0,
    }

    function emitTaskTitles() {
      var listeners = Array.from(taskTitleState.listeners)
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i]() } catch (err) { console.error('[dsh-plugin-dispatch] task title listener failed', err) }
      }
    }

    function normalizeTaskTitleMap(tasks) {
      var titles = {}
      if (!Array.isArray(tasks)) return titles
      for (var i = 0; i < tasks.length; i++) {
        var task = tasks[i]
        if (!task || typeof task !== 'object') continue
        var sessionId = task.taskSessionId ? String(task.taskSessionId) : ''
        var title = task.title ? String(task.title).replace(/\s+/g, ' ').trim() : ''
        if (sessionId && title) titles[sessionId] = title
      }
      return titles
    }

    function sameStringMap(left, right) {
      var lk = Object.keys(left || {})
      var rk = Object.keys(right || {})
      if (lk.length !== rk.length) return false
      for (var i = 0; i < lk.length; i++) {
        var key = lk[i]
        if (left[key] !== right[key]) return false
      }
      return true
    }

    function setTaskTitlesFromTasks(tasks) {
      var titles = normalizeTaskTitleMap(tasks)
      var prev = taskTitleState.snapshot
      var changed = !prev.loaded || !sameStringMap(prev.titles, titles)
      taskTitleState.snapshot = { loaded: true, titles: titles }
      taskTitleState.lastRefreshAt = Date.now()
      if (changed) emitTaskTitles()
    }

    function refreshTaskTitles(force) {
      if (taskTitleState.inflight) return taskTitleState.inflight
      var now = Date.now()
      if (!force && taskTitleState.snapshot.loaded && now - taskTitleState.lastRefreshAt < 3000) {
        return Promise.resolve(taskTitleState.snapshot)
      }
      if (!force && now - taskTitleState.lastAttemptAt < 800) {
        return Promise.resolve(taskTitleState.snapshot)
      }
      taskTitleState.lastAttemptAt = now
      var promise = fetch(API_WORKBENCH, { credentials: 'same-origin', headers: { accept: 'application/json' } })
        .then(function (response) {
          if (!response.ok) throw new Error('HTTP ' + response.status)
          return response.json()
        })
        .then(function (payload) {
          if (!payload || payload.ok !== true) throw new Error((payload && payload.error) || 'invalid response')
          setTaskTitlesFromTasks(payload.tasks)
          return taskTitleState.snapshot
        })
        .catch(function () {
          return taskTitleState.snapshot
        })
      taskTitleState.inflight = promise
      promise.then(function () {
        if (taskTitleState.inflight === promise) taskTitleState.inflight = null
      })
      return promise
    }

    function useTaskTitles() {
      var state = React.useState(function () { return taskTitleState.snapshot })
      var setSnapshot = state[1]
      React.useEffect(function () {
        var alive = true
        var listener = function () { if (alive) setSnapshot(taskTitleState.snapshot) }
        taskTitleState.listeners.add(listener)
        listener()
        if (!taskTitleState.snapshot.loaded && !taskTitleState.inflight) refreshTaskTitles(false)
        return function () {
          alive = false
          taskTitleState.listeners.delete(listener)
        }
      }, [])
      return state[0]
    }

    function fileNameOfPath(value) {
      var text = String(value || '').trim()
      if (!text) return ''
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
        try {
          var parsed = new URL(text)
          text = parsed.pathname || ''
        } catch (err) {
          return ''
        }
      } else {
        text = text.replace(/[?#].*$/, '')
      }
      text = text.replace(/\\/g, '/').replace(/\/+$/g, '')
      if (!text) return ''
      var segment = text.slice(text.lastIndexOf('/') + 1)
      if (!segment) return ''
      try { return decodeURIComponent(segment) } catch (err) { return segment }
    }

    function taskSessionIdFromTabContent(contentId) {
      var raw = String(contentId || '')
      if (raw.indexOf('dsh-resource://') !== 0) return ''
      try {
        var parsed = new URL(raw)
        if (parsed.protocol !== 'dsh-resource:' || parsed.hostname.toLowerCase() !== 'subagentchat') return ''
        var parts = parsed.pathname.split('/').filter(Boolean)
        if (parts.length !== 2 || parts[0] !== 'session') return ''
        return decodeURIComponent(parts[1])
      } catch (err) {
        return ''
      }
    }

    function TaskSessionTabTitle(props) {
      var info = props && props.useTabInfo ? props.useTabInfo() : null
      var tab = info && info.tab ? info.tab : null
      var sessionId = taskSessionIdFromTabContent(tab ? tab.contentId : '')
      var titleState = useTaskTitles()
      var title = sessionId && titleState.titles && titleState.titles[sessionId] ? titleState.titles[sessionId] : ''
      var visible = tab ? tab.visible !== false : true
      React.useEffect(function () {
        if (!sessionId) return
        if (!taskTitleState.snapshot.loaded) {
          refreshTaskTitles(false)
        } else if (visible && Date.now() - taskTitleState.lastRefreshAt > 4000) {
          refreshTaskTitles(false)
        }
      }, [sessionId, visible, titleState.loaded])
      if (title) return title
      return tab && typeof tab.title === 'string' ? tab.title : (sessionId || '')
    }

    function fileNameOfResource(contentId) {
      var raw = String(contentId || '')
      if (!raw) return ''
      var pathname = raw
      if (raw.indexOf('dsh-resource://') === 0) {
        try {
          pathname = new URL(raw).pathname || ''
        } catch (err) {
          return ''
        }
      }
      if (!pathname || pathname.charAt(pathname.length - 1) === '/') return ''
      var segment = pathname.slice(pathname.lastIndexOf('/') + 1)
      if (!segment) return ''
      try { return decodeURIComponent(segment) } catch (err) { return segment }
    }

    function AssetTabTitle(props) {
      var info = props && props.useTabInfo ? props.useTabInfo() : null
      var tab = info && info.tab ? info.tab : null
      var fileName = fileNameOfResource(tab ? tab.contentId : '')
      var fallback = tab && typeof tab.title === 'string' ? tab.title : ''
      var label = fileName || fallback
      var icon = null
      if (P.FileTypeIcon && typeof P.classifyFileType === 'function') {
        try {
          var kind = P.classifyFileType(label || '')
          if (kind) icon = h(P.FileTypeIcon, { kind: kind, size: 16, className: 'dshDsp_assetTabIcon' })
        } catch (err) {}
      }
      return h(React.Fragment, null, icon, label)
    }

    function postDispatchAction(action, payload) {
      var body = Object.assign({}, payload || {}, { action: action })
      return fetch(API_ACTIONS, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
        .then(function (response) {
          return response.json()
            .catch(function () { return { ok: false, error: 'HTTP ' + response.status } })
            .then(function (data) {
              if (!response.ok || !data || data.ok !== true) {
                throw new Error((data && data.error) || ('HTTP ' + response.status))
              }
              return data.result
            })
        })
    }

    function ComposerModelSeat(props) {
      var t = props.t
      var sessionId = props.sessionId ? String(props.sessionId) : ''
      var info = useModelInfo()
      var openState = React.useState(false)
      var open = openState[0]
      var setOpen = openState[1]
      var busyState = React.useState(false)
      var busy = busyState[0]
      var setBusy = busyState[1]
      var errorState = React.useState('')
      var error = errorState[0]
      var setError = errorState[1]
      var aliveRef = React.useRef(true)
      React.useEffect(function () {
        aliveRef.current = true
        return function () { aliveRef.current = false }
      }, [])
      React.useEffect(function () {
        setOpen(false)
        setError('')
        setBusy(false)
      }, [sessionId])
      React.useEffect(function () {
        if (!info.loaded || !sessionId) return
        var known = sessionId === info.bunnySessionId
          || !!(info.taskSessions && Object.prototype.hasOwnProperty.call(info.taskSessions, sessionId))
        if (!known) refreshModelInfo(false)
      }, [sessionId, info.loaded, info.bunnySessionId, info.taskSessions])
      if (!info.loaded || !sessionId) return null
      var catalog = info.catalog || { groups: [] }
      var taskSessions = info.taskSessions || {}
      var overrides = info.taskSessionModels || {}
      if (info.bunnySessionId && sessionId === info.bunnySessionId) {
        var mainSelection = info.main ? (info.main.effective || info.main.saved) : null
        var taskSelection = info.task ? (info.task.effective || info.task.saved || info.task.default) : null
        var mainDisplay = selectionParts(catalog, mainSelection).display || t('model.unknown')
        var taskDisplay = selectionParts(catalog, taskSelection).display || t('model.unknown')
        var tip = t('model.badge.tooltip', { main: mainDisplay, task: taskDisplay })
        return h(P.Tooltip, { label: tip, side: 'top', delayMs: 150, portal: true },
          h('span', {
            className: 'dshDsp_modelBadge',
            'data-dispatch-bunny-assistant-model': 'true',
            'data-model-display': mainDisplay,
            'aria-label': tip,
            title: tip,
          },
            h(P.IconDataOutlineRegular, { size: 16, className: 'dshDsp_modelIcon' }),
            h('span', { className: 'dshDsp_modelBadgeLabel' }, mainDisplay),
          ))
      }
      var isTask = Object.prototype.hasOwnProperty.call(taskSessions, sessionId)
        || Object.prototype.hasOwnProperty.call(overrides, sessionId)
      if (!isTask) return null
      var current = overrides[sessionId] || (info.task ? (info.task.effective || info.task.saved) : null)
      var parts = selectionParts(catalog, current)
      var display = parts.display || t('model.unknown')
      var label = parts.effortName
        ? t('taskModel.selectLabel', { model: parts.modelName, effort: parts.effortName })
        : t('taskModel.selectLabelNoEffort', { model: parts.modelName })
      var items = []
      var groups = Array.isArray(catalog.groups) ? catalog.groups : []
      for (var gi = 0; gi < groups.length; gi++) {
        var group = groups[gi]
        var models = group && Array.isArray(group.models) ? group.models : []
        if (models.length === 0) continue
        items.push({ type: 'label', id: 'group-' + group.id, text: group.name || group.id })
        for (var mi = 0; mi < models.length; mi++) {
          var model = models[mi]
          items.push({ id: modelKeyOf(group.id, model.id), label: model.name || model.id })
        }
      }
      var selectedKey = current ? modelKeyOf(current.provider, current.model) : ''
      var choose = function (key) {
        setOpen(false)
        var next = selectionForModelPick(catalog, key, current)
        if (!next) return
        setBusy(true)
        setError('')
        postDispatchAction('task_session_set_model', {
          session_id: sessionId,
          provider: next.provider,
          model: next.model,
          reasoningEffort: next.reasoningEffort || '',
        })
          .then(function (result) {
            if (!aliveRef.current) return
            setBusy(false)
            var saved = result && result.override ? result.override : next
            applyTaskSessionOverride(sessionId, saved)
          })
          .catch(function (err) {
            if (!aliveRef.current) return
            setBusy(false)
            var message = String(err && err.message ? err.message : err)
            setError(message)
            console.error('[dsh-plugin-dispatch] task session model save failed', message)
          })
      }
      var button = h('button', {
        type: 'button',
        className: 'dshDsp_taskModelBtn',
        'data-dispatch-task-model-select': 'true',
        'data-model-display': display,
        'data-model-session': sessionId,
        'aria-label': label,
        'aria-haspopup': 'menu',
        'aria-expanded': open ? 'true' : 'false',
        'aria-busy': busy ? 'true' : 'false',
        title: error ? t('taskModel.saveFailed', { error: error }) : display,
        disabled: busy,
        onClick: function () {
          if (busy) return
          setError('')
          setOpen(function (value) { return !value })
        },
      },
        h(P.IconDataOutlineRegular, { size: 16, className: 'dshDsp_modelIcon' }),
        h('span', { className: 'dshDsp_taskModelLabel' }, display),
        h(P.IconChevronDownOutlineRegular, { size: 14, className: 'dshDsp_taskModelChevron' }),
      )
      return h(P.Menu, {
        open: open && items.length > 0,
        onClose: function () { setOpen(false) },
        onSelect: choose,
        items: items,
        selectedId: selectedKey || undefined,
        selection: 'check',
        align: 'end',
        side: 'top',
        portal: true,
        autoFocus: true,
        className: 'dshDsp_taskModelAnchor',
        listClassName: 'dshDsp_taskModelMenu',
        anchor: button,
      })
    }

    function renderModelOptions(catalog, selectedKey, t) {
      var groups = catalog && Array.isArray(catalog.groups) ? catalog.groups : EMPTY
      var children = []
      var found = false
      if (!selectedKey) {
        children.push(h('option', { key: '__placeholder', value: '' }, t('settings.selectModel')))
      }
      for (var i = 0; i < groups.length; i++) {
        var group = groups[i]
        var models = group && Array.isArray(group.models) ? group.models : EMPTY
        if (models.length === 0) continue
        var options = models.map(function (model) {
          var key = modelKeyOf(group.id, model.id)
          if (key === selectedKey) found = true
          return h('option', {
            key: key,
            value: key,
            'data-provider': group.id,
            'data-model': model.id,
          }, model.name || model.id)
        })
        children.push(h('optgroup', { key: group.id, label: group.name || group.id }, options))
      }
      if (selectedKey && !found) {
        children.unshift(h('option', { key: '__missing', value: selectedKey }, selectedKey))
      }
      return children
    }

    function renderEffortOptions(entry, selectedEffort, t) {
      var efforts = effortsOfEntry(entry)
      if (efforts.length === 0) {
        return [h('option', { key: '__none', value: '' }, t('settings.effort.none'))]
      }
      var children = []
      var reasoning = entry.model.reasoning || {}
      if (reasoning.defaultEffort === undefined || reasoning.defaultEffort === null || String(reasoning.defaultEffort) === '') {
        children.push(h('option', { key: '__providerDefault', value: '' }, t('settings.effort.providerDefault')))
      }
      for (var i = 0; i < efforts.length; i++) {
        children.push(h('option', { key: efforts[i].id, value: efforts[i].id }, efforts[i].name || efforts[i].id))
      }
      return children
    }

    function BunnySettingsModal(props) {
      var t = props.t
      var open = props.open !== false
      var onClose = props.onClose
      var onSaved = props.onSaved
      var dataState = React.useState(null)
      var data = dataState[0]
      var setData = dataState[1]
      var loadingState = React.useState(true)
      var loading = loadingState[0]
      var setLoading = loadingState[1]
      var loadErrorState = React.useState('')
      var loadError = loadErrorState[0]
      var setLoadError = loadErrorState[1]
      var saveErrorState = React.useState('')
      var saveError = saveErrorState[0]
      var setSaveError = saveErrorState[1]
      var busyState = React.useState(false)
      var busy = busyState[0]
      var setBusy = busyState[1]
      var mainKeyState = React.useState('')
      var mainKey = mainKeyState[0]
      var setMainKey = mainKeyState[1]
      var mainEffortState = React.useState('')
      var mainEffort = mainEffortState[0]
      var setMainEffort = mainEffortState[1]
      var taskKeyState = React.useState('')
      var taskKey = taskKeyState[0]
      var setTaskKey = taskKeyState[1]
      var taskEffortState = React.useState('')
      var taskEffort = taskEffortState[0]
      var setTaskEffort = taskEffortState[1]
      var initialRef = React.useRef({ mainKey: '', mainEffort: '', taskKey: '', taskEffort: '' })
      var aliveRef = React.useRef(true)

      var applyPayload = React.useCallback(function (payload) {
        setData(payload)
        var catalog = payload && payload.catalog ? payload.catalog : { groups: [] }
        var mainSelection = payload && payload.main ? (payload.main.effective || payload.main.saved) : null
        var taskSelection = payload && payload.task ? (payload.task.effective || payload.task.saved) : null
        var mainDraft = normalizeDraftForSelection(catalog, mainSelection)
        var taskDraft = normalizeDraftForSelection(catalog, taskSelection)
        initialRef.current = {
          mainKey: mainDraft.key,
          mainEffort: mainDraft.effort,
          taskKey: taskDraft.key,
          taskEffort: taskDraft.effort,
        }
        setMainKey(mainDraft.key)
        setMainEffort(mainDraft.effort)
        setTaskKey(taskDraft.key)
        setTaskEffort(taskDraft.effort)
      }, [])

      var loadSettings = React.useCallback(function (showLoading) {
        if (showLoading) setLoading(true)
        return fetch(API_SETTINGS, { credentials: 'same-origin', headers: { accept: 'application/json' } })
          .then(function (response) {
            return response.json()
              .catch(function () { return { ok: false, error: 'HTTP ' + response.status } })
              .then(function (payload) {
                if (!response.ok || !payload || payload.ok !== true) {
                  throw new Error((payload && payload.error) || ('HTTP ' + response.status))
                }
                return payload
              })
          })
          .then(function (payload) {
            if (!aliveRef.current) return
            applyPayload(payload)
            setLoadError('')
          })
          .catch(function (err) {
            if (aliveRef.current) setLoadError(String(err && err.message ? err.message : err))
          })
          .then(function () {
            if (aliveRef.current) setLoading(false)
          })
      }, [applyPayload])

      React.useEffect(function () {
        aliveRef.current = true
        setSaveError('')
        loadSettings(true)
        return function () { aliveRef.current = false }
      }, [loadSettings])

      var postAction = function (action, payload) {
        var body = Object.assign({}, payload || {}, { action: action })
        return fetch(API_ACTIONS, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(body),
        })
          .then(function (response) {
            return response.json()
              .catch(function () { return { ok: false, error: 'HTTP ' + response.status } })
              .then(function (result) {
                if (!response.ok || !result || result.ok !== true) {
                  throw new Error((result && result.error) || ('HTTP ' + response.status))
                }
                return result.result
              })
          })
      }

      var catalog = data && data.catalog ? data.catalog : { groups: [] }
      var mainEntry = findModelByKey(catalog, mainKey)
      var taskEntry = findModelByKey(catalog, taskKey)
      var mainEfforts = effortsOfEntry(mainEntry)
      var taskEfforts = effortsOfEntry(taskEntry)

      var onModelChange = function (kind, key) {
        var entry = findModelByKey(catalog, key)
        var effort = defaultEffortOfEntry(entry)
        if (kind === 'main') {
          setMainKey(key)
          setMainEffort(effort)
        } else {
          setTaskKey(key)
          setTaskEffort(effort)
        }
        setSaveError('')
      }

      var handleSave = function () {
        if (busy || !data) return
        var initial = initialRef.current
        var mainChanged = mainKey !== initial.mainKey || mainEffort !== initial.mainEffort
        var taskChanged = taskKey !== initial.taskKey || taskEffort !== initial.taskEffort
        if (!mainChanged && !taskChanged) {
          onClose()
          return
        }
        var mainSelection = mainChanged ? selectionFromDraft(catalog, mainKey, mainEffort) : null
        var taskSelection = taskChanged ? selectionFromDraft(catalog, taskKey, taskEffort) : null
        if ((mainChanged && !mainSelection) || (taskChanged && !taskSelection)) {
          setSaveError(t('settings.selectModelRequired'))
          return
        }
        setBusy(true)
        setSaveError('')
        var chain = Promise.resolve()
        if (mainSelection) {
          chain = chain.then(function () { return postAction('bunny_set_main_model', mainSelection) })
        }
        if (taskSelection) {
          chain = chain.then(function () { return postAction('bunny_set_task_model', taskSelection) })
        }
        chain
          .then(function () { return loadSettings(false) })
          .then(function () {
            if (!aliveRef.current) return
            setBusy(false)
            if (onSaved) onSaved()
            onClose()
          })
          .catch(function (err) {
            if (!aliveRef.current) return
            setBusy(false)
            var message = String(err && err.message ? err.message : err)
            setSaveError(t('settings.saveFailed', { error: message }))
          })
      }

      var handleResetTask = function () {
        if (busy) return
        setBusy(true)
        setSaveError('')
        postAction('bunny_clear_task_model', {})
          .then(function () { return loadSettings(false) })
          .then(function () {
            if (!aliveRef.current) return
            setBusy(false)
            if (onSaved) onSaved()
          })
          .catch(function (err) {
            if (!aliveRef.current) return
            setBusy(false)
            setSaveError(t('settings.saveFailed', { error: String(err && err.message ? err.message : err) }))
          })
      }

      var footer = h('div', { className: 'dshDsp_modalFooter' },
        h(P.Button, {
          variant: 'outline',
          size: 'sm',
          disabled: busy,
          onClick: onClose,
        }, t('settings.cancel')),
        h(P.Button, {
          variant: 'primary',
          size: 'sm',
          disabled: busy || loading || !data,
          'data-dispatch-settings-save': 'true',
          onClick: handleSave,
        }, busy ? t('settings.saving') : t('settings.save')),
      )

      var body
      if (loading && !data) {
        body = h('div', { className: 'dshDsp_settingsState', 'data-dispatch-settings-dialog': 'true' },
          h('p', { className: 'dshDsp_note' }, t('settings.loading')),
        )
      } else if (loadError && !data) {
        body = h('div', { className: 'dshDsp_settingsState', 'data-dispatch-settings-dialog': 'true' },
          h('p', { className: 'dshDsp_settingsError', 'data-dispatch-settings-load-error': 'true' }, t('settings.loadFailed', { error: loadError })),
          h(P.Button, {
            variant: 'outline',
            size: 'sm',
            'data-dispatch-settings-retry': 'true',
            onClick: function () { loadSettings(true) },
          }, t('settings.retry')),
        )
      } else {
        var mainSaved = data && data.main ? data.main.saved : null
        var taskSaved = data && data.task ? data.task.saved : null
        var mainEffective = data && data.main ? data.main.effective : null
        var taskEffective = data && data.task ? data.task.effective : null
        var taskDefault = data && data.task ? data.task.default : null
        body = h('div', { className: 'dshDsp_settingsForm', 'data-dispatch-settings-dialog': 'true' },
          h('section', { className: 'dshDsp_settingsSection', 'data-dispatch-settings-models': 'true' },
            h('div', { className: 'dshDsp_settingsSectionTitle' }, t('settings.sectionModels')),
            h('div', { className: 'dshDsp_settingsRow', 'data-dispatch-settings-row': 'main' },
              h('div', null,
                h('div', { className: 'dshDsp_settingsLabel' }, t('settings.main.title')),
                h('div', { className: 'dshDsp_settingsDesc' }, t('settings.main.desc')),
              ),
              h('div', { className: 'dshDsp_settingsControls' },
                h('label', { className: 'dshDsp_settingsControl' },
                  h('span', { className: 'dshDsp_settingsControlLabel' }, t('settings.model')),
                  h('select', {
                    className: 'dshDsp_select',
                    'data-dispatch-settings-model': 'main',
                    'aria-label': t('settings.main.title') + ' - ' + t('settings.model'),
                    value: mainKey,
                    disabled: busy || loading,
                    onChange: function (event) { onModelChange('main', event.target.value) },
                  }, renderModelOptions(catalog, mainKey, t)),
                ),
                h('label', { className: 'dshDsp_settingsControl' },
                  h('span', { className: 'dshDsp_settingsControlLabel' }, t('settings.effort')),
                  h('select', {
                    className: 'dshDsp_select',
                    'data-dispatch-settings-effort': 'main',
                    'aria-label': t('settings.main.title') + ' - ' + t('settings.effort'),
                    value: mainEffort,
                    disabled: busy || loading || mainEfforts.length === 0,
                    onChange: function (event) { setMainEffort(event.target.value); setSaveError('') },
                  }, renderEffortOptions(mainEntry, mainEffort, t)),
                ),
              ),
              h('div', { className: 'dshDsp_settingsHint' }, t('settings.main.syncHint')),
              !mainSaved && mainEffective
                ? h('div', { className: 'dshDsp_settingsHint', 'data-dispatch-settings-main-default': 'true' }, t('settings.main.followDefault', { model: selectionDisplay(catalog, mainEffective) }))
                : null,
            ),
            h('div', { className: 'dshDsp_settingsDivider' }),
            h('div', { className: 'dshDsp_settingsRow', 'data-dispatch-settings-row': 'task' },
              h('div', null,
                h('div', { className: 'dshDsp_settingsLabel' }, t('settings.task.title')),
                h('div', { className: 'dshDsp_settingsDesc' }, t('settings.task.desc')),
              ),
              h('div', { className: 'dshDsp_settingsControls' },
                h('label', { className: 'dshDsp_settingsControl' },
                  h('span', { className: 'dshDsp_settingsControlLabel' }, t('settings.model')),
                  h('select', {
                    className: 'dshDsp_select',
                    'data-dispatch-settings-model': 'task',
                    'aria-label': t('settings.task.title') + ' - ' + t('settings.model'),
                    value: taskKey,
                    disabled: busy || loading,
                    onChange: function (event) { onModelChange('task', event.target.value) },
                  }, renderModelOptions(catalog, taskKey, t)),
                ),
                h('label', { className: 'dshDsp_settingsControl' },
                  h('span', { className: 'dshDsp_settingsControlLabel' }, t('settings.effort')),
                  h('select', {
                    className: 'dshDsp_select',
                    'data-dispatch-settings-effort': 'task',
                    'aria-label': t('settings.task.title') + ' - ' + t('settings.effort'),
                    value: taskEffort,
                    disabled: busy || loading || taskEfforts.length === 0,
                    onChange: function (event) { setTaskEffort(event.target.value); setSaveError('') },
                  }, renderEffortOptions(taskEntry, taskEffort, t)),
                ),
              ),
              h('div', { className: 'dshDsp_settingsHint' }, t('settings.task.syncHint')),
              h('div', { className: 'dshDsp_settingsResetRow' },
                taskSaved
                  ? h('div', { className: 'dshDsp_settingsHint', 'data-dispatch-settings-task-saved': 'true' }, t('settings.task.savedHint', { model: selectionDisplay(catalog, taskDefault) }))
                  : h('div', { className: 'dshDsp_settingsHint', 'data-dispatch-settings-task-default': 'true' }, t('settings.task.followDefault', { model: selectionDisplay(catalog, taskEffective) })),
                taskSaved
                  ? h(P.Button, {
                      variant: 'outline',
                      size: 'sm',
                      disabled: busy || loading,
                      'data-dispatch-settings-reset-task': 'true',
                      onClick: handleResetTask,
                    }, t('settings.task.reset'))
                  : null,
              ),
            ),
          ),
          saveError ? h('p', { className: 'dshDsp_settingsError', 'data-dispatch-settings-save-error': 'true' }, saveError) : null,
        )
      }

      return h(P.Modal, {
        open: open,
        onClose: onClose,
        title: t('settings.title'),
        closeLabel: t('settings.close'),
        footer: footer,
      }, body)
    }

    function MemoryLedger(props) {
      var memories = Array.isArray(props.memories) ? props.memories : EMPTY
      var t = props.t
      if (memories.length === 0) {
        return h(EmptyState, {
          icon: h(P.IconInfoOutlineRegular, { size: 28 }),
          title: t('memory.empty'),
          hint: t('memory.emptyHint'),
        })
      }
      var groups = [
        { type: 'correction', label: t('memory.type.correction') },
        { type: 'constraint', label: t('memory.type.constraint') },
        { type: 'open_question', label: t('memory.type.open_question') },
      ]
      return h('div', { className: 'dshDsp_memList', 'data-dispatch-memory-ledger': 'true' },
        groups.map(function (group) {
          var items = memories.filter(function (item) { return item.type === group.type })
          return h('section', {
            key: group.type,
            className: 'dshDsp_memGroup',
            'data-memory-group': group.type,
          },
            h('div', { className: 'dshDsp_memGroupHead' },
              h('span', { className: 'dshDsp_memGroupTitle' }, group.label),
              h(P.Tag, { tone: memoryTypeTone(group.type) }, String(items.length)),
            ),
            items.length === 0
              ? h('p', { className: 'dshDsp_note' }, t('memory.emptyGroup'))
              : items.map(function (memory) {
                  var meta = []
                  if (memory.updatedAt) meta.push(h('span', { key: 'upd' }, t('memory.updatedAt', { time: formatTime(memory.updatedAt) })))
                  if (memory.status === 'closed' && memory.closedAt) meta.push(h('span', { key: 'closed' }, t('memory.closedAt', { time: formatTime(memory.closedAt) })))
                  meta.push(h('span', { key: 'id', className: 'dshDsp_mono' }, memory.id))
                  return h('div', {
                    key: memory.id,
                    className: 'dshDsp_memCard',
                    'data-dispatch-memory-id': memory.id,
                    'data-memory-type': memory.type,
                    'data-memory-status': memory.status,
                  },
                    h('div', { className: 'dshDsp_memTop' },
                      h(P.Tag, { tone: memoryTypeTone(memory.type) }, memoryTypeLabel(memory.type, t)),
                      h(P.Tag, { tone: memory.status === 'open' ? 'success' : 'neutral' }, memory.status === 'open' ? t('memory.status.open') : t('memory.status.closed')),
                      h('span', { className: 'dshDsp_memMeta' }, memory.spaceName ? t('memory.space', { space: memory.spaceName }) : t('memory.global')),
                    ),
                    h('p', { className: 'dshDsp_memText' }, memory.text || ''),
                    memory.note ? h('div', { className: 'dshDsp_memMeta' }, t('memory.note', { note: memory.note })) : null,
                    memory.status === 'closed' && memory.closedNote ? h('div', { className: 'dshDsp_memMeta' }, t('memory.closedNote', { note: memory.closedNote })) : null,
                    h('div', { className: 'dshDsp_memMeta' }, meta),
                  )
                }),
          )
        }),
      )
    }

    function ReminderList(props) {
      var reminders = Array.isArray(props.reminders) ? props.reminders : EMPTY
      var t = props.t
      if (reminders.length === 0) {
        return h(EmptyState, {
          icon: h(P.IconAlarmClockOutlineRegular, { size: 28 }),
          title: t('reminders.empty'),
          hint: t('reminders.emptyHint'),
        })
      }
      return h('div', { 'data-dispatch-reminders': 'true' },
        reminders.map(function (reminder) {
          var meta = []
          if (reminder.kind === 'periodic' && reminder.intervalMs > 0) {
            meta.push(h('span', { key: 'interval' }, t('reminders.interval', { seconds: Math.round(reminder.intervalMs / 1000) })))
          }
          if (reminder.status === 'scheduled' && reminder.nextRunAt) {
            meta.push(h('span', { key: 'next' }, t('reminders.next', { time: formatTime(reminder.nextRunAt) })))
          } else if (reminder.dueAt) {
            meta.push(h('span', { key: 'due' }, t('reminders.due', { time: formatTime(reminder.dueAt) })))
          }
          meta.push(h('span', { key: 'fire' }, t('reminders.fireCount', { count: reminder.fireCount || 0 })))
          if (reminder.lastFiredAt) meta.push(h('span', { key: 'lastFired' }, t('reminders.lastFired', { time: formatTime(reminder.lastFiredAt) })))
          if (reminder.lastDeliveredAt) meta.push(h('span', { key: 'lastDelivered' }, t('reminders.lastDelivered', { time: formatTime(reminder.lastDeliveredAt) })))
          if (reminder.spaceName) meta.push(h('span', { key: 'space' }, t('reminders.space', { space: reminder.spaceName })))
          meta.push(h('span', { key: 'id', className: 'dshDsp_mono' }, reminder.id))
          return h('div', {
            key: reminder.id,
            className: 'dshDsp_reminderCard',
            'data-dispatch-reminder-id': reminder.id,
            'data-reminder-kind': reminder.kind,
            'data-reminder-status': reminder.status,
            'data-reminder-fire-count': String(reminder.fireCount || 0),
          },
            h('div', { className: 'dshDsp_reminderTop' },
              h(P.StateDot, { state: reminderDot(reminder.status), size: 10 }),
              h('span', { className: 'dshDsp_reminderTitle' }, reminder.title || reminder.id),
              h(P.Tag, { tone: reminder.kind === 'periodic' ? 'info' : 'neutral' }, reminderKindLabel(reminder.kind, t)),
              h(P.Tag, { tone: reminderStatusTone(reminder.status) }, reminderStatusLabel(reminder.status, t)),
            ),
            h('div', { className: 'dshDsp_subBlock' },
              h('span', { className: 'dshDsp_subTitle' }, t('reminders.prompt')),
              h('p', { className: 'dshDsp_reminderPrompt' }, reminder.prompt || ''),
            ),
            h('div', { className: 'dshDsp_memMeta' }, meta),
          )
        }),
      )
    }

    // -------------------------------------------------------------------------
    // Session panel store (original thin-version activity)
    // -------------------------------------------------------------------------

    function createStore() {
      var entries = new Map()
      var disposed = false

      function entryOf(key) {
        var entry = entries.get(key)
        if (!entry) {
          entry = { tasks: EMPTY, listeners: new Set(), refs: 0, timer: null, loading: false, lastJson: '' }
          entries.set(key, entry)
        }
        return entry
      }

      function poll(key) {
        var entry = entries.get(key)
        if (!entry || entry.loading || disposed) return
        entry.loading = true
        var url = API_TASKS + '?sessionId=' + encodeURIComponent(key)
        fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } })
          .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status)
            return response.json()
          })
          .then(function (data) {
            if (disposed) return
            var tasks = data && Array.isArray(data.tasks) ? data.tasks : []
            var json = JSON.stringify(tasks)
            if (json === entry.lastJson) return
            entry.lastJson = json
            entry.tasks = Object.freeze(tasks)
            var listeners = Array.from(entry.listeners)
            for (var i = 0; i < listeners.length; i++) {
              try { listeners[i]() } catch (err) { console.error('[dsh-plugin-dispatch] listener failed', err) }
            }
          })
          .catch(function () {
            // Transient host/network failures keep the last delivered snapshot.
          })
          .then(function () {
            entry.loading = false
          })
      }

      function acquire(key) {
        var entry = entryOf(key)
        entry.refs += 1
        if (entry.refs === 1 && entry.timer === null) {
          poll(key)
          entry.timer = setInterval(function () { poll(key) }, POLL_MS)
        }
        return entry
      }

      function release(entry) {
        entry.refs -= 1
        if (entry.refs <= 0) {
          entry.refs = 0
          if (entry.timer !== null) {
            clearInterval(entry.timer)
            entry.timer = null
          }
        }
      }

      return {
        watch: function (key, listener) {
          var entry = entryOf(key)
          entry.listeners.add(listener)
          acquire(key)
          var active = true
          return function () {
            if (!active) return
            active = false
            entry.listeners.delete(listener)
            release(entry)
          }
        },
        getTasks: function (key) {
          var entry = entries.get(key)
          return entry ? entry.tasks : EMPTY
        },
        dispose: function () {
          disposed = true
          entries.forEach(function (entry) {
            if (entry.timer !== null) clearInterval(entry.timer)
            entry.timer = null
            entry.listeners.clear()
          })
          entries.clear()
        },
      }
    }

    function toActivityItem(task, t) {
      var live = task.status === 'running'
      var reports = Array.isArray(task.reports) ? task.reports : []
      var lastReport = reports.length > 0 ? reports[reports.length - 1] : null
      var modelText = String(task.model || '')
      if (task.reasoningEffort) modelText += ' · ' + t('meta.effort', { effort: task.reasoningEffort })
      var lines = []
      if (task.spaceName) lines.push(t('meta.space', { space: task.spaceName }))
      if (modelText) lines.push(t('hover.model', { model: modelText }))
      if (task.taskSessionId) lines.push(t('hover.session', { session: task.taskSessionId }))
      if (lastReport && lastReport.reply) lines.push(t('hover.reply', { reply: oneLine(lastReport.reply, 140) }))
      if (task.conclusion) lines.push(t('hover.conclusion', { conclusion: oneLine(task.conclusion, 140) }))
      if (task.failureType) lines.push(t('hover.failureType', { type: failureTypeLabel(task.failureType, t) }))
      if (task.error) lines.push(t('hover.error', { error: oneLine(task.error, 140) }))
      return {
        id: task.id,
        status: activityStatus(task.status),
        text: task.title || task.id,
        time: live ? (task.createdAt || task.updatedAt) : (task.updatedAt || task.createdAt),
        weight: task.status === 'closed' || task.status === 'cancelled' || task.status === 'interrupted' ? 0 : 1,
        action: { kind: 'expand' },
        details: {
          title: task.title || task.id,
          statusText: statusLabel(task.status, t),
          description: lines,
        },
      }
    }

    function TaskDetailPanel(props) {
      var sessionId = String(props.sessionId)
      var itemId = props.itemId
      var t = props.t
      var readTasks = props.readTasks
      var watchTasks = props.watchTasks
      var openSession = props.openSession
      var state = React.useState(function () { return readTasks(sessionId) })
      var tasks = state[0]
      var setTasks = state[1]

      React.useEffect(function () {
        var active = true
        setTasks(readTasks(sessionId))
        var off = watchTasks(sessionId, function () {
          if (active) setTasks(readTasks(sessionId))
        })
        return function () {
          active = false
          off()
        }
      }, [sessionId, readTasks, watchTasks])

      var task = null
      for (var i = 0; i < tasks.length; i++) {
        if (tasks[i] && tasks[i].id === itemId) { task = tasks[i]; break }
      }
      if (!task) return null

      var modelText = String(task.model || '')
      if (task.reasoningEffort) modelText += ' · ' + t('meta.effort', { effort: task.reasoningEffort })
      var children = []

      children.push(h('div', { key: 'meta', className: 'dshDsp_meta' },
        task.spaceName ? h('span', null, t('meta.space', { space: task.spaceName })) : null,
        h('span', null, t('meta.status', { status: statusLabel(task.status, t) })),
        modelText ? h('span', null, t('meta.model', { model: modelText })) : null,
        h('span', null, t('meta.round', { round: task.round || 1 })),
        task.failureType ? h('span', null, t('task.meta.failureType') + '：' + failureTypeLabel(task.failureType, t)) : null,
        task.taskSessionId ? h('span', null, t('meta.session', { session: task.taskSessionId })) : null,
      ))

      if (task.content) {
        children.push(h('div', { key: 'instruction', className: 'dshDsp_panelSection' },
          h('div', { className: 'dshDsp_label' }, t('section.instruction')),
          h('p', { className: 'dshDsp_text' }, task.content),
        ))
      }

      if (task.doneWhen) {
        children.push(h('div', { key: 'doneWhen', className: 'dshDsp_panelSection' },
          h('div', { className: 'dshDsp_label' }, t('section.doneWhen')),
          h('p', { className: 'dshDsp_text' }, task.doneWhen),
        ))
      }

      var panelVer = verificationOf(task)
      var panelReview = latestReviewOf(panelVer)
      if ((panelVer.checks && panelVer.checks.length > 0) || panelReview || (panelVer.manual && panelVer.manual.openIssues && panelVer.manual.openIssues.length > 0)) {
        var panelVerLines = []
        if (panelVer.checks && panelVer.checks.length > 0) {
          panelVerLines.push(t('section.checks') + '：' + t('verification.count', { passed: panelVer.passed, total: panelVer.total }))
        }
        if (panelReview) {
          panelVerLines.push(t('section.review') + '：' + reviewStatusLabel(panelReview.status, t) + (panelReview.summary ? ' — ' + oneLine(panelReview.summary, 120) : ''))
        }
        if (panelVer.manual && panelVer.manual.openIssues && panelVer.manual.openIssues.length > 0) {
          panelVerLines.push(t('section.openIssues') + '：' + panelVer.manual.openIssues.join('；'))
        }
        children.push(h('div', { key: 'verification', className: 'dshDsp_panelSection', 'data-dispatch-panel-verification': 'true' },
          panelVerLines.map(function (line, index) {
            return h('p', { key: 'v-' + index, className: 'dshDsp_text' }, line)
          }),
        ))
      }

      var reports = Array.isArray(task.reports) ? task.reports : []
      if (reports.length > 0) {
        var reportNodes = reports.map(function (report, index) {
          var headChildren = [
            h('span', { key: 'head' }, t('report.head', {
              round: report.round || (index + 1),
              status: reportStatusLabel(report.status, t),
            })),
            reportDeliveryLabel(report, t)
              ? h('span', { key: 'pending', className: 'dshDsp_queued' }, reportDeliveryLabel(report, t))
              : null,
            report.at ? h('span', { key: 'time' }, formatTime(report.at)) : null,
          ]
          return h('div', { key: 'report-' + index, className: 'dshDsp_panelReport' },
            h('div', { className: 'dshDsp_meta' }, headChildren),
            reportErrorText(report, t) ? h('p', { className: 'dshDsp_error' }, reportErrorText(report, t)) : null,
            h('p', { className: 'dshDsp_reportBodyLegacy' }, report.reply || t('report.empty')),
          )
        })
        children.push(h('div', { key: 'reports', className: 'dshDsp_panelSection' },
          h('div', { className: 'dshDsp_label' }, t('section.reports')),
          reportNodes,
        ))
      }

      if (task.status === 'closed' || task.conclusion) {
        children.push(h('div', { key: 'summary', className: 'dshDsp_panelSection' },
          h('div', { className: 'dshDsp_label' }, t('section.summary')),
          h('p', { className: 'dshDsp_text' }, task.conclusion || t('summary.closed')),
        ))
      }

      var deliverables = Array.isArray(task.deliverables) ? task.deliverables : []
      if (deliverables.length > 0) {
        children.push(h('div', { key: 'deliverables', className: 'dshDsp_panelSection' },
          h('div', { className: 'dshDsp_label' }, t('section.deliverables')),
          deliverables.map(function (d, index) {
            return h('div', { key: 'd-' + index, className: 'dshDsp_text' },
              d.name + (d.path ? ' — ' + d.path : '') + (d.note ? '（' + d.note + '）' : ''))
          }),
        ))
      }

      if (task.status === 'running') {
        children.push(h('p', { key: 'running', className: 'dshDsp_note' }, t('task.runningNote')))
      }
      if (task.error) {
        children.push(h('p', { key: 'error', className: 'dshDsp_error' }, task.error))
      }
      if (task.reportError) {
        children.push(h('p', { key: 'reportError', className: 'dshDsp_error' }, task.reportError))
      }

      if (task.taskSessionId) {
        children.push(h('div', { key: 'actions', className: 'dshDsp_actions' },
          h('button', {
            type: 'button',
            className: 'dshDsp_buttonLegacy',
            'data-dispatch-open-session': task.taskSessionId,
            onClick: function () { openSession(task.taskSessionId) },
          }, t('action.openSession')),
        ))
      }

      return h('div', {
        className: 'dshDsp_panel',
        'data-dispatch-task': task.id,
        'data-dispatch-status': task.status,
      }, children)
    }

    // -------------------------------------------------------------------------
    // Workbench: spaces, brief, tasks, task detail & activity
    // -------------------------------------------------------------------------

    function SpaceBar(props) {
      var spaces = props.spaces || EMPTY
      var selectedSpaceId = props.selectedSpaceId
      var onSelect = props.onSelect
      var t = props.t
      return h('div', { className: 'dshDsp_spaceBar', 'data-dispatch-space-list': 'true', role: 'tablist', 'aria-label': t('space.listTitle') },
        spaces.length === 0
          ? h('span', { className: 'dshDsp_note' }, t('space.listTitle'))
          : spaces.map(function (space) {
              var active = selectedSpaceId === space.id
              return h('button', {
                key: space.id,
                type: 'button',
                role: 'tab',
                className: 'dshDsp_spaceChip',
                'data-dispatch-space-id': space.id,
                'data-active': active ? 'true' : 'false',
                'aria-selected': active ? 'true' : 'false',
                'aria-current': active ? 'true' : undefined,
                title: space.goal || space.name || space.id,
                onClick: function () { onSelect(space.id) },
              },
                h(P.StateDot, {
                  state: space.runningCount > 0 ? 'ongoing' : (space.awaitingCount > 0 ? 'warning' : 'idle'),
                  size: 8,
                }),
                h('span', { className: 'dshDsp_spaceChipName' }, space.name || space.id),
                h('span', { className: 'dshDsp_count' }, String(space.taskCount || 0)),
              )
            }),
      )
    }

    function TaskList(props) {
      var tasks = props.tasks
      var selectedTaskId = props.selectedTaskId
      var onSelect = props.onSelect
      var t = props.t
      if (tasks.length === 0) {
        return h(EmptyState, {
          icon: h(P.IconChecklistOutlineRegular, { size: 28 }),
          title: t('workbench.emptySpace'),
          hint: t('workbench.emptySpaceHint'),
        })
      }
      return h('div', { className: 'dshDsp_taskList', 'data-dispatch-task-list': 'true' },
        tasks.map(function (task) {
          var reports = Array.isArray(task.reports) ? task.reports : []
          var last = reports.length > 0 ? reports[reports.length - 1] : null
          var excerpt = task.error || (last && last.reply) || task.reply || ''
          return h('button', {
            key: task.id,
            type: 'button',
            className: 'dshDsp_taskRow',
            'data-dispatch-task-id': task.id,
            'data-dispatch-status': task.status,
            'data-active': selectedTaskId === task.id ? 'true' : 'false',
            onClick: function () { onSelect(task.id) },
          },
            h('div', { className: 'dshDsp_taskTitleLine' },
              h(P.StateDot, { state: statusDot(task.status), size: 10 }),
              h('span', { className: 'dshDsp_taskTitle' }, task.title || task.id),
              h(StatusTag, { status: task.status, t: t }),
            ),
            h('div', { className: 'dshDsp_taskMeta' },
              task.model ? h('span', null, task.model + (task.reasoningEffort ? ' · ' + task.reasoningEffort : '')) : null,
              h('span', null, t('task.roundShort', { round: task.round || 1 })),
              task.updatedAt ? h('span', null, formatTime(task.updatedAt)) : null,
              task.verification && task.verification.total > 0 ? h('span', null, t('task.checksShort', { passed: task.verification.passed, total: task.verification.total })) : null,
              latestReviewOf(verificationOf(task)) ? h('span', null, t('task.reviewShort', { status: reviewStatusLabel(latestReviewOf(verificationOf(task)).status, t) })) : null,
              task.reworkCount > 0 ? h('span', null, t('task.reworkShort', { count: task.reworkCount })) : null,
              task.retryCount > 0 ? h('span', null, t('task.retryShort', { count: task.retryCount })) : null,
              task.deliverables && task.deliverables.length > 0 ? h('span', null, t('section.deliverables') + ' ' + task.deliverables.length) : null,
            ),
            excerpt ? h('p', { className: 'dshDsp_taskExcerpt' }, oneLine(excerpt, 150)) : null,
          )
        }),
      )
    }

    function SpaceBrief(props) {
      var space = props.space
      var t = props.t
      var labels = props.labels
      var sections = Array.isArray(space.sections) ? space.sections : EMPTY
      return h('div', { 'data-dispatch-brief': space.id },
        h('div', { className: 'dshDsp_briefHead' },
          h('span', null, t('brief.updatedAt', { time: formatTime(space.contextUpdatedAt) })),
          h('span', { className: 'dshDsp_inlineMeta' },
            h('span', { className: 'dshDsp_mono' }, t('brief.source')),
            h(P.Button, {
              variant: 'outline',
              size: 'sm',
              icon: h(P.IconEditOutlineRegular, { size: 14 }),
              'data-dispatch-edit-context': 'true',
              onClick: function () { if (props.onEditContext) props.onEditContext() },
            }, t('brief.edit')),
          ),
        ),
        sections.map(function (section, index) {
          var content = String(section.content || '').trim()
          return h('section', { key: (section.key || 's') + '-' + index, className: 'dshDsp_briefCard', 'data-dispatch-brief-section': section.title || '' },
            h('h3', { className: 'dshDsp_briefTitle' }, section.title || t('brief.untitled')),
            content
              ? h(Markdown, { text: content, labels: labels })
              : h('p', { className: 'dshDsp_briefEmpty' }, t('brief.empty')),
          )
        }),
      )
    }

    function ActivityFeed(props) {
      var entries = props.entries
      var t = props.t
      var onOpenTask = props.onOpenTask
      if (entries.length === 0) {
        return h(EmptyState, {
          icon: h(P.IconClockOutlineRegular, { size: 28 }),
          title: t('activity.empty'),
          hint: t('activity.emptyHint'),
        })
      }
      return h('div', { 'data-dispatch-activity': 'true' },
        entries.map(function (entry) {
          var clickable = !!entry.taskId
          var children = [
            h('span', { key: 'dot', className: 'dshDsp_activityDot' }, h(P.StateDot, { state: activityDot(entry.type), size: 10 })),
            h('span', { key: 'main', className: 'dshDsp_activityMain' },
              h('span', { className: 'dshDsp_activityLine' },
                h('span', { className: 'dshDsp_activityTitle' }, entry.title || entry.type),
                h('span', { className: 'dshDsp_activityTime' }, formatTime(entry.at)),
              ),
              entry.detail ? h('span', { className: 'dshDsp_activityDetail' }, entry.detail) : null,
            ),
          ]
          if (clickable) {
            return h('button', {
              key: entry.id,
              type: 'button',
              className: 'dshDsp_activityRow',
              'data-dispatch-activity-id': entry.id,
              onClick: function () { onOpenTask(entry) },
            }, children)
          }
          return h('div', { key: entry.id, className: 'dshDsp_activityRow', 'data-dispatch-activity-id': entry.id }, children)
        }),
      )
    }

    function TaskDetail(props) {
      var task = props.task
      var t = props.t
      var labels = props.labels
      var openSession = props.openSession
      var runAction = props.runAction
      var reworkState = React.useState('')
      var reworkText = reworkState[0]
      var setReworkText = reworkState[1]
      var errState = React.useState('')
      var actionError = errState[0]
      var setActionError = errState[1]
      var busyState = React.useState('')
      var actionBusy = busyState[0]
      var setActionBusy = busyState[1]
      var taskId = task ? task.id : ''
      React.useEffect(function () {
        setReworkText('')
        setActionError('')
        setActionBusy('')
      }, [taskId])
      var runTaskAction = function (action, payload) {
        if (actionBusy) return
        if (!runAction) return
        setActionBusy(action)
        setActionError('')
        Promise.resolve()
          .then(function () {
            return runAction(action, Object.assign({ task_id: task.id }, payload || {}))
          })
          .catch(function (err) {
            setActionError(String(err && err.message ? err.message : err))
          })
          .then(function () { setActionBusy('') })
      }
      if (!task) {
        return h(EmptyState, {
          icon: h(P.IconChecklistOutlineRegular, { size: 28 }),
          title: t('task.selectHint'),
          hint: t('task.selectHintDetail'),
        })
      }
      var modelText = String(task.model || '')
      if (task.reasoningEffort) modelText += ' · ' + t('meta.effort', { effort: task.reasoningEffort })
      var reports = Array.isArray(task.reports) ? task.reports : []
      var deliverables = Array.isArray(task.deliverables) ? task.deliverables : []
      var children = []

      var metaRows = []
      if (task.spaceName) metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.space')), h('span', { key: 'v', className: 'dshDsp_metaValue' }, task.spaceName))
      if (modelText) metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.model')), h('span', { key: 'v', className: 'dshDsp_metaValue' }, modelText))
      metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.round')), h('span', { key: 'v', className: 'dshDsp_metaValue' }, String(task.round || 1)))
      if (task.taskSessionId) metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.session')), h('span', { key: 'v', className: 'dshDsp_metaValue dshDsp_mono' }, task.taskSessionId))
      if (task.stopReason) metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.stopReason')), h('span', { key: 'v', className: 'dshDsp_metaValue' }, task.stopReason))
      if (task.failureType) metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.failureType')), h('span', { key: 'v', className: 'dshDsp_metaValue', 'data-dispatch-failure-type': task.failureType }, failureTypeLabel(task.failureType, t)))
      if ((task.reworkCount || 0) > 0 || (task.retryCount || 0) > 0) {
        metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.rework')), h('span', { key: 'v', className: 'dshDsp_metaValue' },
          t('rework.count', { count: task.reworkCount || 0, max: task.maxReworks || 2 }) + ' · ' + t('retry.count', { count: task.retryCount || 0, max: task.maxRetries || 2 })))
      }
      if (task.createdAt) metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.created')), h('span', { key: 'v', className: 'dshDsp_metaValue' }, formatTime(task.createdAt)))
      if (task.updatedAt) metaRows.push(h('span', { key: 'l', className: 'dshDsp_metaLabel' }, t('task.meta.updated')), h('span', { key: 'v', className: 'dshDsp_metaValue' }, formatTime(task.updatedAt)))

      children.push(h('div', { key: 'head', className: 'dshDsp_detailHead' },
        h('div', { className: 'dshDsp_eyebrow' }, t('task.detailEyebrow')),
        h('div', { className: 'dshDsp_detailTitleRow' },
          h('h2', { className: 'dshDsp_detailTitle' }, task.title || task.id),
          h(StatusTag, { status: task.status, t: t }),
        ),
        h('div', { className: 'dshDsp_metaGrid' }, metaRows),
        task.taskSessionId
          ? h('div', { className: 'dshDsp_openRow' },
              h(P.Button, {
                variant: 'primary',
                size: 'sm',
                className: 'dshDsp_openBtn',
                icon: h(P.IconLinkOutlineRegular, { size: 16 }),
                'data-dispatch-open-session': task.taskSessionId,
                onClick: function () { openSession(task.taskSessionId) },
              }, t('task.openSession')),
            )
          : null,
      ))

      if (task.content) {
        children.push(h('section', { key: 'instruction', className: 'dshDsp_section' },
          h('h3', { className: 'dshDsp_sectionTitle' }, t('section.instruction')),
          h('p', { className: 'dshDsp_bodyText' }, task.content),
        ))
      }

      if (task.doneWhen) {
        children.push(h('section', { key: 'doneWhen', className: 'dshDsp_section' },
          h('h3', { className: 'dshDsp_sectionTitle' }, t('section.doneWhen')),
          h('div', { className: 'dshDsp_doneBox' }, task.doneWhen),
        ))
      }

      var ver = verificationOf(task)
      var review = latestReviewOf(ver)
      if ((task.checks && task.checks.length > 0) || (ver.checks && ver.checks.length > 0) || ver.checkedAt) {
        children.push(h('section', { key: 'checks', className: 'dshDsp_section', 'data-dispatch-section': 'checks', 'data-verification-status': ver.status || 'pending' },
          h('h3', { className: 'dshDsp_sectionTitle' },
            h('span', null, t('section.checks')),
            h('span', { className: 'dshDsp_inlineMeta' },
              h(P.Tag, { tone: verificationTone(ver.status) }, verificationLabel(ver.status, t)),
              ver.total > 0 ? h('span', null, t('verification.count', { passed: ver.passed, total: ver.total })) : null,
              ver.checkedAt ? h('span', null, formatTime(ver.checkedAt)) : null,
            ),
          ),
          h(CheckList, { checks: ver.checks, t: t }),
        ))
      }

      if (review) {
        children.push(h('section', { key: 'review', className: 'dshDsp_section', 'data-dispatch-section': 'review' },
          h('h3', { className: 'dshDsp_sectionTitle' },
            h('span', null, t('section.review')),
            h('span', { className: 'dshDsp_reviewHeadMeta' }, reviewStatusLabel(review.status, t)),
          ),
          h(ReviewBlock, { review: review, ver: ver, t: t, openSession: openSession }),
        ))
      }

      var reworkHistory = Array.isArray(task.reworkHistory) ? task.reworkHistory : []
      if (reworkHistory.length > 0 || (task.reworkCount || 0) > 0 || (task.retryCount || 0) > 0) {
        var reworkNodes = reworkHistory.map(function (entry, index) {
          return h('div', { key: 'rw-' + index, className: 'dshDsp_reworkRow', 'data-rework-round': String(entry.round || '') },
            h('div', { className: 'dshDsp_reworkHead' },
              h(P.Tag, { tone: entry.source === 'auto_review' ? 'warning' : 'neutral' }, entry.source === 'auto_review' ? t('rework.source.auto_review') : t('rework.source.coordinator')),
              h('span', null, t('task.roundShort', { round: entry.round || 1 })),
              entry.at ? h('span', null, formatTime(entry.at)) : null,
            ),
            entry.feedback ? h('p', { className: 'dshDsp_bodyText' }, entry.feedback) : null,
            entry.issues && entry.issues.length > 0 ? h('ul', { className: 'dshDsp_issueList' }, entry.issues.map(function (issue, issueIndex) {
              return h('li', { key: 'rwi-' + issueIndex }, issue)
            })) : null,
          )
        })
        children.push(h('section', { key: 'rework', className: 'dshDsp_section', 'data-dispatch-section': 'rework' },
          h('h3', { className: 'dshDsp_sectionTitle' },
            h('span', null, t('section.rework')),
            h('span', { className: 'dshDsp_inlineMeta' },
              (task.reworkCount || 0) > 0 ? h('span', null, t('rework.count', { count: task.reworkCount, max: task.maxReworks || 2 })) : null,
              (task.retryCount || 0) > 0 ? h('span', null, t('retry.count', { count: task.retryCount, max: task.maxRetries || 2 })) : null,
            ),
          ),
          reworkNodes.length > 0 ? reworkNodes : h('p', { className: 'dshDsp_note' }, t('rework.empty')),
        ))
      }

      children.push(h('section', { key: 'reports', className: 'dshDsp_section', 'data-dispatch-section': 'reports' },
        h('h3', { className: 'dshDsp_sectionTitle' }, t('section.reports')),
        reports.length === 0
          ? h('p', { className: 'dshDsp_note' }, t('task.noReports'))
          : reports.map(function (report, index) {
              var reportChildren = [
                h('div', { key: 'head', className: 'dshDsp_reportHead' },
                  h('span', null, t('report.head', {
                    round: report.round || (index + 1),
                    status: reportStatusLabel(report.status, t),
                  })),
                  reportDeliveryLabel(report, t)
                    ? h('span', { className: 'dshDsp_queued' }, reportDeliveryLabel(report, t))
                    : null,
                  report.at ? h('span', null, formatTime(report.at)) : null,
                ),
                reportErrorText(report, t) ? h('p', { key: 'error', className: 'dshDsp_error' }, reportErrorText(report, t)) : null,
                report.reply
                  ? h('div', { key: 'reply', className: 'dshDsp_reportBody' }, h(Markdown, { text: report.reply, labels: labels }))
                  : h('p', { key: 'empty', className: 'dshDsp_note' }, t('report.empty')),
              ]
              if (report.file) {
                var file = report.file
                reportChildren.push(h('div', {
                  key: 'file',
                  className: 'dshDsp_reportFile',
                  'data-dispatch-report-file': String(report.round || (index + 1)),
                  'data-report-file-exists': file.exists ? 'true' : 'false',
                },
                  h('div', { className: 'dshDsp_reportFileHead' },
                    h('span', null, t('section.reportFile')),
                    file.exists
                      ? h(P.Tag, { tone: 'success' }, t('reportFile.exists', { size: file.size || 0 }))
                      : h(P.Tag, { tone: 'danger' }, t('reportFile.missing')),
                    file.truncated ? h(P.Tag, { tone: 'warning' }, t('reportFile.truncated')) : null,
                  ),
                  h('div', { className: 'dshDsp_reportFilePath' }, file.resolvedPath || file.path || ''),
                  file.exists
                    ? (file.content
                        ? h('div', { className: 'dshDsp_reportBody' }, h(Markdown, { text: file.content, labels: labels }))
                        : h('p', { className: 'dshDsp_note' }, t('reportFile.empty')))
                    : h('p', { className: 'dshDsp_error' }, file.error || t('reportFile.missing')),
                ))
              }
              return h('div', { key: 'report-' + index, className: 'dshDsp_report', 'data-dispatch-report': String(report.round || index + 1) }, reportChildren)
            }),
      ))

      if (task.conclusion || task.status === 'closed' || task.status === 'taken_over' || (ver.manual && ver.manual.conclusion)) {
        var summaryNodes = [
          h('h3', { key: 'title', className: 'dshDsp_sectionTitle' },
            h('span', null, t('section.summary')),
            task.closedAt ? h('span', null, formatTime(task.closedAt)) : null,
          ),
          task.conclusion
            ? h('p', { key: 'conclusion', className: 'dshDsp_bodyText' }, task.conclusion)
            : h('p', { key: 'empty', className: 'dshDsp_note' }, task.status === 'taken_over' ? t('summary.takenOver') : t('summary.closed')),
        ]
        if (ver.manual) {
          if (ver.manual.evidence && ver.manual.evidence.length > 0) {
            summaryNodes.push(h('div', { key: 'evidence', className: 'dshDsp_subBlock', 'data-dispatch-evidence': 'true' },
              h('span', { className: 'dshDsp_subTitle' }, t('summary.evidence')),
              h('ul', { className: 'dshDsp_list' }, ver.manual.evidence.map(function (item, index) {
                return h('li', { key: 'ev-' + index }, item)
              })),
            ))
          }
          summaryNodes.push(h('div', { key: 'openIssues', className: 'dshDsp_subBlock', 'data-dispatch-open-issues': 'true' },
            h('span', { className: 'dshDsp_subTitle' }, t('summary.openIssues')),
            ver.manual.openIssues && ver.manual.openIssues.length > 0
              ? h('ul', { className: 'dshDsp_issueList' }, ver.manual.openIssues.map(function (item, index) {
                  return h('li', { key: 'oi-' + index }, item)
                }))
              : h('p', { className: 'dshDsp_note' }, t('summary.noOpenIssues')),
          ))
        }
        children.push(h('section', { key: 'summary', className: 'dshDsp_section', 'data-dispatch-section': 'summary' }, summaryNodes))
      }

      children.push(h('section', { key: 'deliverables', className: 'dshDsp_section', 'data-dispatch-section': 'deliverables' },
        h('h3', { className: 'dshDsp_sectionTitle' },
          h('span', null, t('section.deliverables')),
          deliverables.length > 0 ? h('span', null, String(deliverables.length)) : null,
        ),
        deliverables.length === 0
          ? h('p', { className: 'dshDsp_note' }, task.status === 'closed' ? t('deliverable.empty') : t('deliverable.emptyRunning'))
          : deliverables.map(function (d, index) {
              var validationTag = null
              if (d.exists === true) validationTag = h(P.Tag, { tone: 'success', 'data-deliverable-exists': 'true' }, t('deliverable.verified'))
              else if (d.exists === false) validationTag = h(P.Tag, { tone: 'danger', 'data-deliverable-exists': 'false' }, t('deliverable.missing'))
              return h('div', {
                key: d.id || ('d-' + index),
                className: 'dshDsp_deliverable',
                'data-dispatch-deliverable': d.id || ('d-' + index),
                'data-deliverable-exists': d.exists === true ? 'true' : (d.exists === false ? 'false' : 'unknown'),
              },
                h('span', { className: 'dshDsp_deliverableIcon' }, h(P.IconDeliverDocRegular, { size: 16 })),
                h('div', { className: 'dshDsp_deliverableMain' },
                  h('span', { className: 'dshDsp_deliverableName' }, d.name || '交付物'),
                  d.path ? h('span', { className: 'dshDsp_deliverablePath' }, d.path) : null,
                  h('div', { className: 'dshDsp_inlineMeta' },
                    validationTag,
                    d.size != null ? h('span', null, t('deliverable.size', { size: d.size })) : null,
                    d.checkedAt ? h('span', null, t('deliverable.checkedAt', { time: formatTime(d.checkedAt) })) : null,
                  ),
                  d.resolvedPath ? h('span', { className: 'dshDsp_deliverablePath' }, d.resolvedPath) : null,
                  d.error ? h('span', { className: 'dshDsp_error' }, d.error) : null,
                  d.note ? h('span', { className: 'dshDsp_deliverableNote' }, d.note) : null,
                ),
              )
            }),
      ))

      if (task.status === 'running') {
        children.push(h('section', { key: 'running', className: 'dshDsp_section' },
          h('p', { className: 'dshDsp_note' }, t('task.runningNote')),
        ))
      }
      if (task.error) {
        children.push(h('section', { key: 'error', className: 'dshDsp_section' },
          h('p', { className: 'dshDsp_error' }, task.error),
        ))
      }
      if (task.reportError) {
        children.push(h('section', { key: 'reportError', className: 'dshDsp_section' },
          h('p', { className: 'dshDsp_error' }, task.reportError),
        ))
      }

      var actionButtons = []
      var status = task.status
      if (status === 'queued' || status === 'running' || status === 'verifying') {
        actionButtons.push(h(P.Button, {
          key: 'stop',
          variant: 'outline',
          size: 'sm',
          disabled: !!actionBusy,
          'data-dispatch-action': 'task_stop',
          onClick: function () { runTaskAction('task_stop', {}) },
        }, t('action.task.stop')))
      }
      if (status === 'queued' || status === 'running' || status === 'verifying' || status === 'stopped' || status === 'taken_over') {
        actionButtons.push(h(P.Button, {
          key: 'cancel',
          variant: 'outline',
          size: 'sm',
          disabled: !!actionBusy,
          'data-dispatch-action': 'task_cancel',
          onClick: function () { runTaskAction('task_cancel', {}) },
        }, t('action.task.cancel')))
      }
      if (status === 'stopped') {
        actionButtons.push(h(P.Button, {
          key: 'resume',
          variant: 'primary',
          size: 'sm',
          disabled: !!actionBusy,
          'data-dispatch-action': 'task_resume',
          onClick: function () { runTaskAction('task_resume', {}) },
        }, t('action.task.resume')))
      }
      if (status === 'taken_over') {
        actionButtons.push(h(P.Button, {
          key: 'complete',
          variant: 'primary',
          size: 'sm',
          disabled: !!actionBusy,
          'data-dispatch-action': 'task_complete',
          onClick: function () { runTaskAction('task_complete', {}) },
        }, t('action.task.complete')))
      }
      if (status === 'verifying') {
        actionButtons.push(h(P.Button, {
          key: 'rework',
          variant: 'outline',
          size: 'sm',
          disabled: !!actionBusy,
          'data-dispatch-action': 'task_rework',
          onClick: function () {
            if (!reworkText.trim()) {
              setActionError(t('action.task.reworkRequired'))
              return
            }
            runTaskAction('task_rework', { message: reworkText.trim() })
          },
        }, t('action.task.rework')))
        actionButtons.push(h(P.Button, {
          key: 'complete',
          variant: 'primary',
          size: 'sm',
          disabled: !!actionBusy,
          'data-dispatch-action': 'task_complete',
          onClick: function () { runTaskAction('task_complete', {}) },
        }, t('action.task.complete')))
      }
      if (actionButtons.length > 0) {
        var actionChildren = [
          h('h3', { key: 'title', className: 'dshDsp_sectionTitle' },
            h('span', null, t('task.actionsTitle')),
            actionBusy ? h('span', { className: 'dshDsp_note' }, t('action.task.busy')) : null,
          ),
        ]
        if (status === 'verifying') {
          actionChildren.push(h('div', { key: 'rework', className: 'dshDsp_reworkBox' },
            h('span', { className: 'dshDsp_fieldLabel' }, t('action.task.reworkLabel')),
            h('textarea', {
              className: 'dshDsp_textarea dshDsp_reworkInput',
              'data-dispatch-rework-input': 'true',
              value: reworkText,
              placeholder: t('action.task.reworkPlaceholder'),
              onChange: function (event) { setReworkText(event.target.value) },
            }),
          ))
        }
        actionChildren.push(h('div', { key: 'buttons', className: 'dshDsp_actionBar' }, actionButtons))
        if (actionError) {
          actionChildren.push(h('p', { key: 'error', className: 'dshDsp_actionError', 'data-dispatch-action-error': 'true' }, actionError))
        }
        children.push(h('section', { key: 'actions', className: 'dshDsp_section', 'data-dispatch-section': 'actions' }, actionChildren))
      }

      return h('div', { className: 'dshDsp_detailBody', 'data-dispatch-task-detail': task.id }, children)
    }

    // -------------------------------------------------------------------------
    // Workbench (VM106 structure): 我的事项 / 搜索 / 动态 / 事项 → 任务 · 资料 · 简报
    // -------------------------------------------------------------------------

    var PINNED_SPACES_KEY = 'dsh.dispatch.bunny.pinnedSpaces.v1'
    var WB_ACTIVITY_LIMIT = 6
    var WB_GROUP_ASSET_LIMIT = 3

    function readPinnedSpaces() {
      try {
        var raw = window.localStorage.getItem(PINNED_SPACES_KEY)
        var parsed = raw ? JSON.parse(raw) : []
        if (!Array.isArray(parsed)) return []
        return parsed.filter(function (id) { return typeof id === 'string' && id })
      } catch (err) {
        return []
      }
    }

    function writePinnedSpaces(ids) {
      try {
        window.localStorage.setItem(PINNED_SPACES_KEY, JSON.stringify(ids))
      } catch (err) {
        // Pinning is a view preference; a blocked localStorage keeps it in memory only.
      }
    }

    function wbContextSection(text, heading) {
      var lines = String(text || '').split(/\r?\n/)
      var collected = []
      var inside = false
      for (var i = 0; i < lines.length; i++) {
        var match = /^##\s+(.*)$/.exec(lines[i].trim())
        if (match) {
          if (inside) break
          inside = match[1].trim() === heading
          continue
        }
        if (inside) collected.push(lines[i])
      }
      return collected.join('\n').trim()
    }

    function wbLatestProgress(space) {
      if (!space) return ''
      return wbContextSection(space.contextContent || '', '最新进展')
    }

    function wbTimeLabel(ms, now, t) {
      if (!Number.isFinite(ms)) return ''
      var age = now - ms
      if (age < 60000) return t('wb.time.justNow')
      var date = new Date(ms)
      var nowDate = new Date(now)
      var sameDay = date.getFullYear() === nowDate.getFullYear() && date.getMonth() === nowDate.getMonth() && date.getDate() === nowDate.getDate()
      var clock = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
      if (sameDay) {
        if (age < 3600000) return t('wb.time.minutes', { count: Math.floor(age / 60000) })
        return t('wb.time.hours', { count: Math.floor(age / 3600000) })
      }
      var yesterday = new Date(now - 86400000)
      var isYesterday = date.getFullYear() === yesterday.getFullYear() && date.getMonth() === yesterday.getMonth() && date.getDate() === yesterday.getDate()
      if (isYesterday) return t('wb.time.yesterday', { clock: clock })
      return t('wb.time.date', { month: date.getMonth() + 1, day: date.getDate(), clock: clock })
    }

    function wbTaskGroup(task) {
      var status = task && task.status
      if (status === 'queued') return 'todo'
      if (status === 'running' || status === 'verifying') return 'running'
      return 'finished'
    }

    function wbTaskStatusText(task, t) {
      var status = task && task.status
      switch (status) {
        case 'queued': return t('wb.status.todo')
        case 'running': return t('wb.status.running')
        case 'verifying': return t('wb.status.awaitingConclusion')
        case 'closed': return t('wb.status.closed')
        case 'completed': return t('wb.status.completed')
        case 'stopped': return t('wb.status.stopped')
        case 'cancelled': return t('wb.status.cancelled')
        case 'taken_over': return t('wb.status.takenOver')
        case 'failed': return t('wb.status.failed')
        case 'interrupted': return t('wb.status.interrupted')
        default: return String(status || '')
      }
    }

    function wbTaskTime(task) {
      if (!task) return undefined
      if (wbTaskGroup(task) === 'finished') return task.closedAt || task.updatedAt || task.createdAt
      return task.updatedAt || task.createdAt
    }

    function wbTaskMeta(task, now, t) {
      var time = wbTimeLabel(wbTaskTime(task), now, t)
      var group = wbTaskGroup(task)
      if (group !== 'finished' && task.status !== 'verifying') return time
      var label = wbTaskStatusText(task, t)
      return time ? label + ' · ' + time : label
    }

    function wbTaskQuoteText(task, t) {
      var title = task && (task.title || task.id) ? String(task.title || task.id) : ''
      var status = task ? wbTaskStatusText(task, t) : ''
      return '任务「' + title + '」' + (status ? '（' + status + '）' : '')
    }

    function wbTaskLinks(task) {
      var deliverables = Array.isArray(task.deliverables) ? task.deliverables : EMPTY
      var out = []
      for (var i = 0; i < deliverables.length; i++) {
        var d = deliverables[i]
        if (!d) continue
        var path = String(d.path || d.resolvedPath || '')
        var label = String(d.name || path || '')
        if (!label) continue
        out.push({
          id: d.id || ('d-' + i),
          label: label,
          href: /^https?:\/\//i.test(path) ? path : '',
        })
      }
      return out
    }

    function wbAssetKind(path) {
      var value = String(path || '')
      if (/^https?:\/\//i.test(value)) return 'link'
      var clean = value.split(/[?#]/)[0].toLowerCase()
      var dot = clean.lastIndexOf('.')
      var ext = dot >= 0 ? clean.slice(dot + 1) : ''
      if (ext === 'md' || ext === 'markdown') return 'markdown'
      if (ext === 'pdf') return 'pdf'
      if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].indexOf(ext) >= 0) return 'image'
      if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].indexOf(ext) >= 0) return 'office'
      if (['txt', 'log', 'csv', 'tsv', 'json', 'yaml', 'yml', 'xml', 'ini', 'conf', 'toml', 'rst'].indexOf(ext) >= 0) return 'text'
      if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'sh', 'bash', 'html', 'htm', 'css', 'scss', 'sql', 'go', 'rs', 'java', 'rb', 'php', 'c', 'h', 'cpp', 'hpp', 'swift', 'kt'].indexOf(ext) >= 0) return 'code'
      return 'document'
    }

    function wbAssetCategory(path) {
      var kind = wbAssetKind(path)
      if (kind === 'link') return 'link'
      if (kind === 'image') return 'image'
      return 'document'
    }

    function wbSpaceAssets(spaceId, tasks) {
      var items = []
      var seen = {}
      for (var i = 0; i < tasks.length; i++) {
        var task = tasks[i]
        if (!task || task.spaceId !== spaceId) continue
        var sessionKey = task.taskSessionId || task.id
        var sessionTitle = String(task.title || '').trim()
        var deliverables = Array.isArray(task.deliverables) ? task.deliverables : EMPTY
        for (var j = 0; j < deliverables.length; j++) {
          var d = deliverables[j]
          if (!d) continue
          var path = String(d.path || d.resolvedPath || '')
          var resolvedPath = String(d.resolvedPath || (/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(path) ? path : ''))
          var name = String(d.name || path || '')
          if (!name) continue
          var key = 'd:' + task.id + ':' + (d.id || path || j)
          var pathKey = 'p:' + task.id + ':' + path
          if (seen[key] || (path && seen[pathKey])) continue
          seen[key] = true
          if (path) seen[pathKey] = true
          items.push({
            id: key,
            sessionId: sessionKey,
            taskSessionId: task.taskSessionId || '',
            sessionTitle: sessionTitle,
            spaceId: spaceId,
            name: name,
            path: path,
            resolvedPath: resolvedPath,
            kind: wbAssetKind(resolvedPath || path),
            category: wbAssetCategory(path),
            deliveredAtMs: d.addedAt || task.closedAt || task.updatedAt || task.createdAt || 0,
            exists: d.exists === true ? true : (d.exists === false ? false : null),
          })
        }
        var reports = Array.isArray(task.reports) ? task.reports : EMPTY
        for (var k = 0; k < reports.length; k++) {
          var report = reports[k]
          var file = report && report.file
          if (!file || file.exists !== true) continue
          var filePath = String(file.resolvedPath || file.path || '')
          var fileName = String(file.path || '').split(/[\\/]/).pop() || 'report.md'
          var reportKey = 'r:' + task.id + ':' + (report.round || k + 1)
          var dedupe = 'p:' + task.id + ':' + filePath
          if (!filePath || seen[dedupe] || seen[reportKey]) continue
          seen[reportKey] = true
          seen[dedupe] = true
          items.push({
            id: reportKey,
            sessionId: sessionKey,
            taskSessionId: task.taskSessionId || '',
            sessionTitle: sessionTitle,
            spaceId: spaceId,
            name: fileName,
            path: filePath,
            resolvedPath: String(file.resolvedPath || (/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(filePath) ? filePath : '')),
            kind: wbAssetKind(filePath),
            category: 'document',
            deliveredAtMs: report.at || file.readAt || task.updatedAt || task.createdAt || 0,
            exists: true,
          })
        }
      }
      items.sort(function (left, right) { return (right.deliveredAtMs || 0) - (left.deliveredAtMs || 0) })
      return items
    }

    function wbAssetGroups(assets, filter, t) {
      var kept = filter === 'document'
        ? assets.filter(function (asset) { return asset.category === 'document' })
        : assets
      var groups = []
      var index = {}
      for (var i = 0; i < kept.length; i++) {
        var asset = kept[i]
        var key = asset.sessionId || 'none'
        if (index[key] === undefined) {
          index[key] = groups.length
          groups.push({
            sessionId: key,
            title: String(asset.sessionTitle || '').trim() || t('wb.untitledSession'),
            items: [],
          })
        }
        groups[index[key]].items.push(asset)
      }
      return groups
    }

    function wbCopyText(text) {
      var value = String(text || '')
      var fallback = function () {
        try {
          var area = document.createElement('textarea')
          area.value = value
          area.setAttribute('readonly', 'true')
          area.style.position = 'fixed'
          area.style.opacity = '0'
          document.body.appendChild(area)
          area.select()
          var ok = document.execCommand('copy')
          document.body.removeChild(area)
          return ok
        } catch (err) {
          return false
        }
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        return navigator.clipboard.writeText(value).then(function () { return true }, function () { return fallback() })
      }
      return Promise.resolve(fallback())
    }

    function WorkbenchMenu(props) {
      var openState = React.useState(false)
      var open = openState[0]
      var setOpen = openState[1]
      var wrapRef = React.useRef(null)
      React.useEffect(function () {
        if (!open) return undefined
        var onDoc = function (event) {
          if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false)
        }
        var onKey = function (event) { if (event.key === 'Escape') setOpen(false) }
        document.addEventListener('mousedown', onDoc)
        document.addEventListener('keydown', onKey)
        return function () {
          document.removeEventListener('mousedown', onDoc)
          document.removeEventListener('keydown', onKey)
        }
      }, [open])
      var kind = props.kind || 'row'
      return h('div', { className: props.wrapClass || 'dshDsp_wbMenuWrap', ref: wrapRef, 'data-dispatch-menu': kind, 'data-open': open ? 'true' : 'false' },
        h('button', {
          type: 'button',
          className: props.buttonClass || 'dshDsp_wbMenuBtn',
          'data-dispatch-menu-trigger': kind,
          'aria-label': props.label,
          'aria-haspopup': 'menu',
          'aria-expanded': open ? 'true' : 'false',
          title: props.label,
          onClick: function (event) {
            event.stopPropagation()
            setOpen(!open)
          },
        }, props.triggerIcon || h(P.IconEllipsisOutlineRegular, { size: 16 })),
        open
          ? h('div', { className: 'dshDsp_wbMenu', role: 'menu' },
              (props.items || []).map(function (item) {
                return h('button', {
                  key: item.key,
                  type: 'button',
                  role: 'menuitem',
                  className: 'dshDsp_wbMenuItem',
                  'data-dispatch-menu-item': item.key,
                  disabled: !!item.disabled,
                  onClick: function (event) {
                    event.stopPropagation()
                    setOpen(false)
                    if (item.onSelect) item.onSelect()
                  },
                },
                  item.icon ? h('span', { className: 'dshDsp_wbMenuIcon' }, item.icon) : null,
                  h('span', { className: 'dshDsp_wbMenuLabel' }, item.label),
                )
              }),
            )
          : null,
      )
    }

    function WbStatusGlyph(props) {
      var group = props.group
      if (group === 'finished') {
        return h('span', { className: 'dshDsp_wbStatusGlyph', 'data-group': group, 'aria-hidden': 'true' }, h(P.IconCheckOutlineRegular, { size: 15 }))
      }
      if (group === 'running') {
        return h('span', { className: 'dshDsp_wbStatusGlyph', 'data-group': group, 'aria-hidden': 'true' },
          h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
            h('circle', { cx: 8, cy: 8, r: 5.6, stroke: 'currentColor', strokeWidth: 1.5 }),
            h('path', { d: 'M8 2.4a5.6 5.6 0 0 1 0 11.2z', fill: 'currentColor' }),
          ))
      }
      return h('span', { className: 'dshDsp_wbStatusGlyph', 'data-group': group, 'aria-hidden': 'true' },
        h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
          h('circle', { cx: 8, cy: 8, r: 5.6, stroke: 'currentColor', strokeWidth: 1.5 }),
        ))
    }

    function WbAssetGlyph(props) {
      var kind = props.kind || 'document'
      if (kind === 'link') return h(P.IconLinkOutlineRegular, { size: 15 })
      if (kind === 'code') return h(P.IconCodeOutlineRegular, { size: 15 })
      if (kind === 'document') return h(P.IconDeliverDocRegular, { size: 15 })
      var strokeProps = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }
      var children
      if (kind === 'markdown') {
        children = [
          h('rect', { key: 'r', x: 2, y: 3, width: 12, height: 10, rx: 2 }),
          h('path', { key: 'm', d: 'M4.6 10.2V6l2 2 2-2v4.2' }),
          h('path', { key: 'a', d: 'M11 6v4.2m0 0-1.2-1.2M11 10.2l1.2-1.2' }),
        ]
      } else if (kind === 'image') {
        children = [
          h('rect', { key: 'r', x: 2, y: 3, width: 12, height: 10, rx: 2 }),
          h('circle', { key: 'c', cx: 5.6, cy: 6.1, r: 1, fill: 'currentColor', stroke: 'none' }),
          h('path', { key: 'p', d: 'M2.8 11.2l3-2.8 2.4 2.2 2.2-2.2 2.8 2.8' }),
        ]
      } else if (kind === 'pdf') {
        children = [
          h('path', { key: 'f', d: 'M4 2.2h4.8l3.2 3.2v8.4H4z' }),
          h('text', { key: 't', x: 8, y: 10.8, textAnchor: 'middle', fontSize: 4.2, fontWeight: 700, fill: 'currentColor', stroke: 'none' }, 'PDF'),
        ]
      } else if (kind === 'office') {
        children = [
          h('rect', { key: 'r', x: 2, y: 3, width: 12, height: 10, rx: 2 }),
          h('path', { key: 'g1', d: 'M2 6.3h12M2 9.7h12M6 3v10M10 3v10' }),
        ]
      } else {
        children = [
          h('path', { key: 'f', d: 'M4 2.2h4.8l3.2 3.2v8.4H4z' }),
          h('path', { key: 'l1', d: 'M5.8 7h4.4M5.8 9.2h4.4M5.8 11.4h2.8' }),
        ]
      }
      return h('svg', Object.assign({ width: 15, height: 15, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, strokeProps), children)
    }

    function WbAssetRow(props) {
      var asset = props.asset
      var t = props.t
      var kind = asset.kind || wbAssetKind(asset.resolvedPath || asset.path || asset.name)
      var time = wbTimeLabel(asset.deliveredAtMs, props.now, t)
      var body = [
        h('span', { key: 'icon', className: 'dshDsp_wbAssetIcon', 'data-kind': kind, 'data-category': asset.category }, h(WbAssetGlyph, { kind: kind })),
        h('span', { key: 'name', className: 'dshDsp_wbAssetName' }, asset.name),
      ]
      var open = props.onOpen
      return h('div', { className: 'dshDsp_wbAssetRow', 'data-dispatch-asset-id': asset.id, 'data-asset-category': asset.category, 'data-asset-kind': kind },
        h('button', {
          type: 'button',
          className: 'dshDsp_wbAssetOpen',
          'data-dispatch-asset-open': asset.id,
          'aria-label': t('wb.openAsset', { name: asset.name }),
          title: asset.resolvedPath || asset.path || asset.name,
          onClick: function (event) {
            event.stopPropagation()
            if (open) open(asset)
          },
        }, body),
        time ? h('span', { className: 'dshDsp_wbAssetTime' }, time) : null,
      )
    }

    function WbTaskRow(props) {
      var task = props.task
      var t = props.t
      var variant = props.variant === 'detail' ? 'detail' : 'list'
      var group = wbTaskGroup(task)
      var title = task.title || task.id
      var timeText = wbTimeLabel(wbTaskTime(task), props.now, t)
      var statusText = wbTaskStatusText(task, t)
      var links = wbTaskLinks(task)
      var open = props.onOpen
      var handleClick = function (event) {
        if (!open) return
        var target = event.target
        if (target && typeof target.closest === 'function' && target.closest('a,button,input,textarea,select,[role="menu"]')) return
        open()
      }
      var handleKeyDown = function (event) {
        if (!open || event.target !== event.currentTarget) return
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        open()
      }
      var menuItems = [
        {
          key: 'detail',
          label: t('wb.task.menuDetail'),
          icon: h(P.IconChecklistOutlineRegular, { size: 14 }),
          onSelect: function () { if (props.onOpenDetail) props.onOpenDetail(task) },
        },
        {
          key: 'quote',
          label: t('wb.task.quote'),
          icon: h(P.IconQuoteOutlineRegular, { size: 14 }),
          onSelect: function () { if (props.onQuote) props.onQuote(task) },
        },
        {
          key: 'copy-session',
          label: t('wb.task.copySessionId'),
          icon: h(P.IconCopyOutlineRegular, { size: 14 }),
          disabled: !task.taskSessionId,
          onSelect: function () { if (task.taskSessionId && props.onCopySession) props.onCopySession(task.taskSessionId) },
        },
      ]
      var menu = h(WorkbenchMenu, {
        kind: 'task',
        label: t('wb.task.menu', { title: title }),
        wrapClass: 'dshDsp_wbMenuWrap dshDsp_wbRowMenu',
        items: menuItems,
      })
      var waitingNote = task.error || task.reportError || ''
      return h('div', {
        className: variant === 'detail' ? 'dshDsp_wbTaskRow dshDsp_wbTaskRowDetail' : 'dshDsp_wbTaskRow',
        role: open ? 'link' : undefined,
        tabIndex: open ? 0 : undefined,
        'aria-label': open ? t('wb.openTaskSession', { title: title }) : undefined,
        'data-dispatch-task-id': task.id,
        'data-dispatch-status': task.status,
        'data-wb-task-group': group,
        'data-wb-task-variant': variant,
        onClick: handleClick,
        onKeyDown: handleKeyDown,
      },
        variant === 'list' ? h(WbStatusGlyph, { group: group }) : null,
        h('div', { className: 'dshDsp_wbTaskBody' },
          h('div', { className: 'dshDsp_wbTaskHead' },
            h('span', { className: 'dshDsp_wbTaskTitle' }, title),
            h('span', { className: 'dshDsp_wbTaskTrail' },
              timeText ? h('span', { className: 'dshDsp_wbTaskTime' }, timeText) : null,
              menu,
            ),
          ),
          variant === 'detail'
            ? h('div', { className: 'dshDsp_wbTaskMetaRow' },
                h(WbStatusGlyph, { group: group }),
                h('span', { className: 'dshDsp_wbTaskMetaLabel' }, statusText),
              )
            : null,
          waitingNote ? h('p', { className: 'dshDsp_wbTaskError' }, waitingNote) : null,
          links.length > 0
            ? h('ul', { className: 'dshDsp_wbTaskLinks' }, links.map(function (link) {
                return h('li', { key: link.id, className: 'dshDsp_wbTaskLink' },
                  link.href
                    ? h('a', { className: 'dshDsp_wbTaskLinkAnchor', href: link.href, target: '_blank', rel: 'noreferrer noopener' },
                        h(P.IconLinkOutlineRegular, { size: 13 }), h('span', null, link.label))
                    : h('span', { className: 'dshDsp_wbTaskLinkLabel' },
                        h(P.IconLinkOutlineRegular, { size: 13 }), h('span', null, link.label)),
                )
              }))
            : null,
        ),
      )
    }

    function WbSpaceGroup(props) {
      var group = props.group
      var t = props.t
      var collapsed = props.collapsed
      return h('section', { className: 'dshDsp_wbGroup', 'data-dispatch-group': group.key },
        h('div', { className: 'dshDsp_wbGroupHead' },
          h('button', {
            type: 'button',
            className: 'dshDsp_wbGroupToggle',
            'aria-expanded': collapsed ? 'false' : 'true',
            'data-dispatch-group-toggle': group.key,
            onClick: props.onToggle,
          },
            h('span', { className: 'dshDsp_wbGroupTitle' }, group.title),
            h(P.IconChevronDownOutlineRegular, { size: 14, className: 'dshDsp_wbChevron', 'data-open': collapsed ? 'false' : 'true' }),
          ),
          group.key === 'assets'
            ? h('button', {
                type: 'button',
                className: 'dshDsp_wbLinkBtn',
                'data-dispatch-group-all': 'true',
                onClick: props.onOpenAssets,
              }, t('wb.group.all'))
            : null,
        ),
        collapsed
          ? null
          : group.key === 'assets'
            ? h('ul', { className: 'dshDsp_wbAssetList' }, group.assets.map(function (asset) {
                return h('li', { key: asset.id }, h(WbAssetRow, { asset: asset, now: props.now, t: t, onOpen: props.onOpenAsset }))
              }))
            : h('ul', { className: 'dshDsp_wbTaskList' }, group.tasks.map(function (task) {
                return h('li', { key: task.id }, h(WbTaskRow, {
                  task: task,
                  variant: 'list',
                  now: props.now,
                  t: t,
                  onOpen: function () { props.onOpenTask(task) },
                  onOpenDetail: function () { if (props.onOpenDetail) props.onOpenDetail(task) },
                  onQuote: function () { if (props.onQuote) props.onQuote(task) },
                  onCopySession: props.onCopySession,
                }))
              })),
      )
    }

    function WbSpaceRow(props) {
      var space = props.space
      var t = props.t
      var expanded = props.expanded
      var pinned = props.pinned
      var now = props.now
      var tasks = props.tasks
      var assets = props.assets
      var time = wbTimeLabel(space.updatedAt || space.contextUpdatedAt || space.createdAt, now, t)
      var progress = props.progress || ''
      var progressOpenState = React.useState(false)
      var progressOpen = progressOpenState[0]
      var setProgressOpen = progressOpenState[1]
      React.useEffect(function () {
        if (!expanded) setProgressOpen(false)
      }, [expanded])
      var taskCount = typeof space.taskCount === 'number' ? space.taskCount : tasks.length
      var groups = []
      if (assets.length > 0) {
        groups.push({
          key: 'assets',
          title: t('wb.group.assets'),
          assets: assets.slice(0, WB_GROUP_ASSET_LIMIT),
          tasks: [],
        })
      }
      var running = tasks.filter(function (task) { return wbTaskGroup(task) === 'running' })
      var todo = tasks.filter(function (task) { return wbTaskGroup(task) === 'todo' })
      var finished = tasks.filter(function (task) { return wbTaskGroup(task) === 'finished' })
      if (running.length > 0) groups.push({ key: 'running', title: t('wb.group.running'), tasks: running, assets: [] })
      if (todo.length > 0) groups.push({ key: 'todo', title: t('wb.group.todo'), tasks: todo, assets: [] })
      if (finished.length > 0) groups.push({ key: 'finished', title: t('wb.group.finished', { count: finished.length }), tasks: finished, assets: [] })
      return h('li', {
        className: expanded ? 'dshDsp_wbSpaceRow dshDsp_wbSpaceRowExpanded' : 'dshDsp_wbSpaceRow',
        'data-dispatch-space-row': space.id,
        'data-pinned': pinned ? 'true' : 'false',
        'data-expanded': expanded ? 'true' : 'false',
      },
        h('div', { className: 'dshDsp_wbSpaceHead' },
          h('button', {
            type: 'button',
            className: 'dshDsp_wbSpaceToggle',
            'aria-expanded': expanded ? 'true' : 'false',
            'data-dispatch-space-toggle': space.id,
            onClick: props.onToggleExpand,
          },
            pinned ? h(P.IconPinFillRegular, { size: 13, className: 'dshDsp_wbPinMark' }) : null,
            h('span', { className: 'dshDsp_wbSpaceName' }, space.name || space.id),
            taskCount > 0 ? h('span', { className: 'dshDsp_wbSpaceCount', title: t('space.taskCount', { count: taskCount }) }, '· ' + taskCount) : null,
            h(P.IconChevronDownOutlineRegular, { size: 14, className: 'dshDsp_wbChevron', 'data-open': expanded ? 'true' : 'false' }),
          ),
          time ? h('span', { className: 'dshDsp_wbSpaceTime' }, time) : null,
          h(WorkbenchMenu, {
            kind: 'space',
            label: t('wb.space.menu', { name: space.name || space.id }),
            wrapClass: 'dshDsp_wbMenuWrap dshDsp_wbRowMenu',
            items: [
              {
                key: pinned ? 'unpin' : 'pin',
                label: pinned ? t('wb.space.unpin') : t('wb.space.pin'),
                icon: pinned ? h(P.IconPinFillRegular, { size: 14 }) : h(P.IconPinOutlineRegular, { size: 14 }),
                onSelect: props.onTogglePin,
              },
              {
                key: 'detail',
                label: t('wb.space.detail'),
                icon: h(P.IconInfoOutlineRegular, { size: 14 }),
                onSelect: props.onOpenDetail,
              },
            ],
          }),
        ),
        expanded
          ? h('div', { className: 'dshDsp_wbSpaceBody' },
              progress ? h('div', { className: 'dshDsp_wbSpaceProgressBlock', 'data-dispatch-space-progress-block': space.id },
                h('button', {
                  type: 'button',
                  className: 'dshDsp_wbSpaceProgressToggle',
                  'aria-expanded': progressOpen ? 'true' : 'false',
                  'data-dispatch-space-progress-toggle': space.id,
                  onClick: function (event) {
                    if (event && event.stopPropagation) event.stopPropagation()
                    setProgressOpen(function (value) { return !value })
                  },
                },
                  h('span', { className: 'dshDsp_wbSpaceProgressTitle' }, t('wb.detail.progress')),
                  h('span', {
                    className: 'dshDsp_wbSpaceProgressChevron',
                    'data-open': progressOpen ? 'true' : 'false',
                  }, h(P.IconChevronDownOutlineRegular, { size: 14 })),
                ),
                progressOpen
                  ? h('p', { className: 'dshDsp_wbSpaceProgress', 'data-dispatch-space-progress': space.id }, progress)
                  : null,
              ) : null,
              groups.length > 0
                ? groups.map(function (group) {
                    var key = space.id + ':' + group.key
                    return h(WbSpaceGroup, {
                      key: group.key,
                      group: group,
                      now: now,
                      t: t,
                      collapsed: group.key === 'assets'
                        ? (props.expandedAssetGroups || []).indexOf(key) < 0
                        : props.collapsedGroups.indexOf(key) >= 0,
                      onToggle: function () { props.onToggleGroup(key) },
                      onOpenAssets: function () { if (props.onOpenAssets) props.onOpenAssets(); else props.onOpenDetail() },
                      onOpenTask: props.onOpenTask,
                      onOpenDetail: props.onOpenTaskDetail,
                      onQuote: props.onQuote,
                      onCopySession: props.onCopySession,
                      onOpenAsset: props.onOpenAsset,
                    })
                  })
                : h('p', { className: 'dshDsp_quiet', 'data-dispatch-space-empty': space.id }, t('wb.spaceEmpty')),
            )
          : null,
      )
    }

    function WbActivityFeed(props) {
      var t = props.t
      var entries = props.entries || EMPTY
      var count = typeof props.count === 'number' ? props.count : entries.length
      var expanded = props.expanded
      var spaceNames = props.spaceNames || {}
      var shown = entries.slice(0, WB_ACTIVITY_LIMIT)
      return h('section', { className: 'dshDsp_wbActivity', 'data-dispatch-activity': 'true' },
        h('div', { className: 'dshDsp_wbActivityHead' },
          h('button', {
            type: 'button',
            className: 'dshDsp_wbActivityToggle',
            'aria-expanded': expanded ? 'true' : 'false',
            'data-dispatch-activity-toggle': 'true',
            onClick: props.onToggle,
          },
            h('span', { className: 'dshDsp_wbActivityTitle' }, t('wb.activity')),
            h('span', { className: 'dshDsp_wbActivityCount', title: t('wb.activityCount', { count: count }) }, '· ' + count),
            h(P.IconChevronDownOutlineRegular, { size: 14, className: 'dshDsp_wbChevron', 'data-open': expanded ? 'true' : 'false' }),
          ),
        ),
        expanded
          ? (shown.length > 0
              ? h('ul', { className: 'dshDsp_wbActivityList', 'data-dispatch-activity-list': 'true' }, shown.map(function (entry) {
                  var time = wbTimeLabel(entry.at, props.now, t)
                  var spaceName = entry.spaceId ? (spaceNames[entry.spaceId] || '') : ''
                  var children = [
                    h('span', { key: 'dot', className: 'dshDsp_activityDot' }, h(P.StateDot, { state: activityDot(entry.type), size: 10 })),
                    h('span', { key: 'main', className: 'dshDsp_activityMain' },
                      h('span', { className: 'dshDsp_activityLine' },
                        h('span', { className: 'dshDsp_activityTitle' }, entry.title || entry.type),
                        h('span', { className: 'dshDsp_activityTime' }, time),
                      ),
                      entry.detail ? h('span', { className: 'dshDsp_activityDetail' }, entry.detail) : null,
                      spaceName ? h('span', { className: 'dshDsp_wbActivitySpace' }, spaceName) : null,
                    ),
                  ]
                  var clickable = !!(entry.taskId && props.onOpenTask)
                  if (clickable) {
                    return h('li', { key: entry.id, className: 'dshDsp_wbActivityItem', 'data-dispatch-activity-id': entry.id, 'data-activity-type': entry.type },
                      h('button', { type: 'button', className: 'dshDsp_activityRow', onClick: function () { props.onOpenTask(entry) } }, children),
                    )
                  }
                  return h('li', { key: entry.id, className: 'dshDsp_wbActivityItem', 'data-dispatch-activity-id': entry.id, 'data-activity-type': entry.type },
                    h('div', { className: 'dshDsp_activityRow' }, children),
                  )
                }))
              : h('p', { className: 'dshDsp_quiet', 'data-dispatch-no-activity': 'true' }, t('wb.activityEmpty')))
          : null,
      )
    }

    function WbSpaceDetail(props) {
      var space = props.space
      var t = props.t
      var labels = props.labels
      var now = props.now
      var tasks = props.tasks
      var assets = props.assets
      var tab = props.tab
      var progress = wbLatestProgress(space)
      var shownTasks = props.statusFilter === 'all'
        ? tasks
        : tasks.filter(function (task) { return wbTaskGroup(task) === props.statusFilter })
      var assetGroups = wbAssetGroups(assets, props.assetFilter, t)
      var tabItems = [
        { value: 'tasks', label: t('wb.detail.tasks', { count: tasks.length }) },
        { value: 'assets', label: t('wb.detail.assets', { count: assets.length }) },
        { value: 'brief', label: t('wb.detail.brief') },
      ]
      return h('div', { className: 'dshDsp_wbDetail', 'data-dispatch-space-detail': space.id },
        h('div', { className: 'dshDsp_wbDetailTop' },
          h('button', {
            type: 'button',
            className: 'dshDsp_wbBackBtn',
            'data-dispatch-detail-back': 'true',
            onClick: props.onBack,
          },
            h(P.IconChevronLeftOutlineRegular, { size: 16 }),
            h('span', null, t('wb.backToSpaces')),
          ),
        ),
        h('div', { className: 'dshDsp_wbDetailTitleRow' },
          h('h2', { className: 'dshDsp_wbDetailName' }, space.name || space.id),
          h('button', {
            type: 'button',
            className: 'dshDsp_wbIconBtn',
            'data-dispatch-edit-space': 'true',
            'aria-label': t('wb.detail.renameLabel', { name: space.name || space.id }),
            title: t('wb.detail.rename'),
            onClick: props.onEditSpace,
          }, h(P.IconEditOutlineRegular, { size: 15 })),
        ),
        space.goal ? h('section', { className: 'dshDsp_wbDetailSection' },
          h('h3', { className: 'dshDsp_wbDetailSectionTitle' }, t('wb.detail.goal')),
          h('p', { className: 'dshDsp_wbDetailText' }, space.goal),
        ) : null,
        progress ? h('section', { className: 'dshDsp_wbDetailSection', 'data-dispatch-detail-progress': space.id },
          h('h3', { className: 'dshDsp_wbDetailSectionTitle' }, t('wb.detail.progress')),
          h('p', { className: 'dshDsp_wbDetailText' }, progress),
        ) : null,
        space.project ? h('p', { className: 'dshDsp_wbDetailProject' }, t('space.project', { project: space.project })) : null,
        h('div', { className: 'dshDsp_wbTabs', role: 'tablist', 'aria-label': t('wb.detail.tabs') },
          tabItems.map(function (item) {
            var active = tab === item.value
            return h('button', {
              key: item.value,
              type: 'button',
              role: 'tab',
              className: 'dshDsp_wbTab',
              'aria-selected': active ? 'true' : 'false',
              'data-active': active ? 'true' : 'false',
              'data-dispatch-detail-tab': item.value,
              onClick: function () { props.onTabChange(item.value) },
            }, item.label)
          }),
        ),
        tab === 'brief'
          ? h('div', { className: 'dshDsp_wbDetailPanel', role: 'tabpanel', 'data-dispatch-detail-panel': 'brief' },
              h(SpaceBrief, {
                space: space,
                t: t,
                labels: labels,
                onEditContext: props.onEditContext,
              }))
          : tab === 'assets'
            ? h('div', { className: 'dshDsp_wbDetailPanel', role: 'tabpanel', 'data-dispatch-detail-panel': 'assets' },
                h('div', { className: 'dshDsp_wbAssetFilters', role: 'group', 'aria-label': t('wb.detail.assetsFilterLabel') },
                  h('button', {
                    type: 'button',
                    className: 'dshDsp_wbFilterChip',
                    'aria-pressed': props.assetFilter === 'all' ? 'true' : 'false',
                    'data-active': props.assetFilter === 'all' ? 'true' : 'false',
                    'data-dispatch-asset-filter': 'all',
                    onClick: function () { props.onAssetFilterChange('all') },
                  }, t('wb.asset.all')),
                  h('button', {
                    type: 'button',
                    className: 'dshDsp_wbFilterChip',
                    'aria-pressed': props.assetFilter === 'document' ? 'true' : 'false',
                    'data-active': props.assetFilter === 'document' ? 'true' : 'false',
                    'data-dispatch-asset-filter': 'document',
                    onClick: function () { props.onAssetFilterChange('document') },
                  }, t('wb.asset.document')),
                ),
                assetGroups.length > 0
                  ? assetGroups.map(function (group) {
                      return h('section', { key: group.sessionId, className: 'dshDsp_wbAssetGroup' },
                        h('h4', { className: 'dshDsp_wbAssetGroupTitle' },
                          h('span', null, group.title),
                          h('span', { className: 'dshDsp_wbAssetGroupCount' }, String(group.items.length)),
                        ),
                        h('ul', { className: 'dshDsp_wbAssetList' }, group.items.map(function (asset) {
                          return h('li', { key: asset.id }, h(WbAssetRow, { asset: asset, now: now, t: t, onOpen: props.onOpenAsset }))
                        })),
                      )
                    })
                  : h('p', { className: 'dshDsp_quiet', 'data-dispatch-assets-empty': 'true' },
                      assets.length === 0 ? t('wb.detail.assetsEmpty') : t('wb.detail.assetsFilterEmpty')),
              )
            : h('div', { className: 'dshDsp_wbDetailPanel', role: 'tabpanel', 'data-dispatch-detail-panel': 'tasks' },
                h('div', { className: 'dshDsp_wbTaskFilter', title: t('wb.task.filterCaption') },
                  h('span', { className: 'dshDsp_wbTaskFilterCaption' }, t('wb.task.filterCaption')),
                  h('select', {
                    className: 'dshDsp_wbSelect',
                    'aria-label': t('wb.task.filterLabel'),
                    'data-dispatch-status-filter': 'true',
                    value: props.statusFilter,
                    onChange: function (event) { props.onStatusFilterChange(event.target.value) },
                  },
                    h('option', { value: 'all' }, t('wb.task.filter.all')),
                    h('option', { value: 'todo' }, t('wb.task.filter.todo')),
                    h('option', { value: 'running' }, t('wb.task.filter.running')),
                    h('option', { value: 'finished' }, t('wb.task.filter.finished')),
                  ),
                ),
                shownTasks.length > 0
                  ? h('ul', { className: 'dshDsp_wbTaskList', 'data-dispatch-detail-tasks': 'true' }, shownTasks.map(function (task) {
                      return h('li', { key: task.id }, h(WbTaskRow, {
                        task: task,
                        variant: 'detail',
                        now: now,
                        t: t,
                        onOpen: function () { props.onOpenTask(task) },
                        onOpenDetail: function () { if (props.onOpenDetail) props.onOpenDetail(task) },
                        onQuote: function () { if (props.onQuote) props.onQuote(task) },
                        onCopySession: props.onCopySession,
                      }))
                    }))
                  : h('p', { className: 'dshDsp_quiet', 'data-dispatch-tasks-empty': 'true' },
                      tasks.length === 0 ? t('wb.detail.tasksEmpty') : t('wb.detail.tasksFilterEmpty')),
              ),
      )
    }

    function WorkbenchPage(props) {
      var t = props.t
      var openSession = props.openSession
      var quoteTaskInComposer = props.quoteTask
      var openAssetInSidebar = props.openAsset
      var snapState = React.useState(null)
      var snapshot = snapState[0]
      var setSnapshot = snapState[1]
      var errState = React.useState('')
      var error = errState[0]
      var setError = errState[1]
      var loadingState = React.useState(true)
      var loading = loadingState[0]
      var setLoading = loadingState[1]
      var queryState = React.useState('')
      var query = queryState[0]
      var setQuery = queryState[1]
      var activityExpandedState = React.useState(false)
      var activityExpanded = activityExpandedState[0]
      var setActivityExpanded = activityExpandedState[1]
      var expandedIdsState = React.useState([])
      var expandedIds = expandedIdsState[0]
      var setExpandedIds = expandedIdsState[1]
      var collapsedGroupsState = React.useState([])
      var collapsedGroups = collapsedGroupsState[0]
      var setCollapsedGroups = collapsedGroupsState[1]
      var expandedAssetGroupsState = React.useState([])
      var expandedAssetGroups = expandedAssetGroupsState[0]
      var setExpandedAssetGroups = expandedAssetGroupsState[1]
      var pinnedIdsState = React.useState(readPinnedSpaces)
      var pinnedIds = pinnedIdsState[0]
      var setPinnedIds = pinnedIdsState[1]
      var detailSpaceIdState = React.useState(null)
      var detailSpaceId = detailSpaceIdState[0]
      var setDetailSpaceId = detailSpaceIdState[1]
      var detailTabState = React.useState('tasks')
      var detailTab = detailTabState[0]
      var setDetailTab = detailTabState[1]
      var statusFilterState = React.useState('all')
      var statusFilter = statusFilterState[0]
      var setStatusFilter = statusFilterState[1]
      var assetFilterState = React.useState('all')
      var assetFilter = assetFilterState[0]
      var setAssetFilter = assetFilterState[1]
      var selectedTaskIdState = React.useState(null)
      var selectedTaskId = selectedTaskIdState[0]
      var setSelectedTaskId = selectedTaskIdState[1]
      var spaceModalState = React.useState(null)
      var spaceModal = spaceModalState[0]
      var setSpaceModal = spaceModalState[1]
      var contextOpenState = React.useState(false)
      var contextOpen = contextOpenState[0]
      var setContextOpen = contextOpenState[1]
      var settingsOpenState = React.useState(false)
      var settingsOpen = settingsOpenState[0]
      var setSettingsOpen = settingsOpenState[1]
      var ledgerModalState = React.useState(null)
      var ledgerModal = ledgerModalState[0]
      var setLedgerModal = ledgerModalState[1]
      var flashState = React.useState('')
      var flash = flashState[0]
      var setFlash = flashState[1]
      var flashTimerRef = React.useRef(null)
      var lastJson = React.useRef('')
      var lastTaskSessionSig = React.useRef('')
      var aliveRef = React.useRef(true)

      var load = React.useCallback(function (showLoading) {
        if (showLoading) setLoading(true)
        fetch(API_WORKBENCH, { credentials: 'same-origin', headers: { accept: 'application/json' } })
          .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status)
            return response.json()
          })
          .then(function (data) {
            if (!aliveRef.current) return
            if (!data || data.ok !== true) throw new Error((data && data.error) || 'invalid response')
            try { setTaskTitlesFromTasks(data.tasks) } catch (err) {}
            var json = JSON.stringify(data)
            if (json !== lastJson.current) {
              lastJson.current = json
              setSnapshot(data)
            }
            var taskSig = (Array.isArray(data.tasks) ? data.tasks : [])
              .map(function (task) { return task && task.taskSessionId ? String(task.taskSessionId) : '' })
              .filter(Boolean)
              .sort()
              .join('|')
            if (taskSig !== lastTaskSessionSig.current || !modelInfoState.snapshot.loaded) {
              lastTaskSessionSig.current = taskSig
              refreshModelInfo(true)
            }
            setError('')
          })
          .catch(function (err) {
            if (aliveRef.current) setError(String(err && err.message ? err.message : err))
          })
          .then(function () {
            if (aliveRef.current) setLoading(false)
          })
      }, [])

      var runAction = React.useCallback(function (action, payload) {
        var body = Object.assign({}, payload || {}, { action: action })
        return fetch(API_ACTIONS, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(body),
        })
          .then(function (response) {
            return response.json()
              .catch(function () { return { ok: false, error: 'HTTP ' + response.status } })
              .then(function (data) {
                if (!response.ok || !data || data.ok !== true) {
                  throw new Error((data && data.error) || ('HTTP ' + response.status))
                }
                return data.result
              })
          })
          .then(function (result) {
            load(false)
            return result
          })
      }, [load])

      React.useEffect(function () {
        aliveRef.current = true
        load(true)
        var timer = setInterval(function () { load(false) }, WB_POLL_MS)
        var onVis = function () { if (!document.hidden) load(false) }
        document.addEventListener('visibilitychange', onVis)
        return function () {
          aliveRef.current = false
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVis)
          if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
        }
      }, [load])

      var showFlash = function (message) {
        setFlash(message)
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
        flashTimerRef.current = setTimeout(function () { setFlash('') }, 2200)
      }

      var spaces = snapshot && Array.isArray(snapshot.spaces) ? snapshot.spaces : EMPTY
      var tasks = snapshot && Array.isArray(snapshot.tasks) ? snapshot.tasks : EMPTY
      var activity = snapshot && Array.isArray(snapshot.activity) ? snapshot.activity : EMPTY
      var memories = snapshot && Array.isArray(snapshot.memories) ? snapshot.memories : EMPTY
      var reminders = snapshot && Array.isArray(snapshot.reminders) ? snapshot.reminders : EMPTY
      var now = Date.now()

      var spaceNames = React.useMemo(function () {
        var map = {}
        for (var i = 0; i < spaces.length; i++) map[spaces[i].id] = spaces[i].name || spaces[i].id
        return map
      }, [spaces])

      var tasksBySpace = React.useMemo(function () {
        var map = {}
        for (var i = 0; i < tasks.length; i++) {
          var task = tasks[i]
          if (!task || !task.spaceId) continue
          if (!map[task.spaceId]) map[task.spaceId] = []
          map[task.spaceId].push(task)
        }
        return map
      }, [tasks])

      var assetsBySpace = React.useMemo(function () {
        var map = {}
        for (var i = 0; i < spaces.length; i++) {
          map[spaces[i].id] = wbSpaceAssets(spaces[i].id, tasks)
        }
        return map
      }, [spaces, tasks])

      var detailSpace = null
      for (var di = 0; di < spaces.length; di++) {
        if (spaces[di].id === detailSpaceId) { detailSpace = spaces[di]; break }
      }
      var selectedTask = null
      for (var ti = 0; ti < tasks.length; ti++) {
        if (tasks[ti].id === selectedTaskId) { selectedTask = tasks[ti]; break }
      }

      React.useEffect(function () {
        if (detailSpaceId && spaces.length > 0) {
          var exists = false
          for (var i = 0; i < spaces.length; i++) if (spaces[i].id === detailSpaceId) { exists = true; break }
          if (!exists) setDetailSpaceId(null)
        }
        if (selectedTaskId && snapshot) {
          var taskExists = false
          for (var j = 0; j < tasks.length; j++) if (tasks[j].id === selectedTaskId) { taskExists = true; break }
          if (!taskExists) setSelectedTaskId(null)
        }
      }, [spaces, tasks, detailSpaceId, selectedTaskId, snapshot])

      var mdLabels = React.useMemo(function () {
        return {
          code: { copyLabel: t('common.copy'), copiedLabel: t('common.copied') },
          footnotes: t('common.footnotes'),
        }
      }, [t])

      var togglePin = function (spaceId) {
        var next = pinnedIds.indexOf(spaceId) >= 0
          ? pinnedIds.filter(function (id) { return id !== spaceId })
          : pinnedIds.concat([spaceId])
        writePinnedSpaces(next)
        setPinnedIds(next)
      }
      var toggleExpand = function (spaceId) {
        setExpandedIds(function (prev) {
          return prev.indexOf(spaceId) >= 0 ? prev.filter(function (id) { return id !== spaceId }) : prev.concat([spaceId])
        })
      }
      var toggleGroup = function (key) {
        if (String(key).slice(-7) === ':assets') {
          setExpandedAssetGroups(function (prev) {
            return prev.indexOf(key) >= 0 ? prev.filter(function (item) { return item !== key }) : prev.concat([key])
          })
          return
        }
        setCollapsedGroups(function (prev) {
          return prev.indexOf(key) >= 0 ? prev.filter(function (item) { return item !== key }) : prev.concat([key])
        })
      }
      var openDetail = function (spaceId, tab) {
        setDetailSpaceId(spaceId)
        setDetailTab(tab || 'tasks')
        setSelectedTaskId(null)
        setStatusFilter('all')
        setAssetFilter('all')
      }
      var openTaskDetail = function (task, fromDetail) {
        if (!task) return
        setSelectedTaskId(task.id)
        if (!fromDetail) setDetailSpaceId(null)
      }
      var openTaskSession = function (task, fromDetail) {
        if (!task) return
        if (task.taskSessionId) {
          openSession(task.taskSessionId)
          return
        }
        openTaskDetail(task, fromDetail)
      }
      var openActivityTask = function (entry) {
        if (!entry || !entry.taskId) return
        var task = null
        for (var i = 0; i < tasks.length; i++) if (tasks[i].id === entry.taskId) { task = tasks[i]; break }
        if (!task) return
        openTaskDetail(task, false)
      }
      var copySession = function (sessionId) {
        wbCopyText(sessionId).then(function (ok) {
          showFlash(ok ? t('wb.task.copied') : t('wb.task.copyFailed'))
        })
      }
      var quoteTask = function (task) {
        if (!quoteTaskInComposer) {
          showFlash(t('wb.task.quoteFailed'))
          return
        }
        var ok = false
        try { ok = quoteTaskInComposer(task) } catch (err) { ok = false }
        showFlash(ok ? t('wb.task.quoted') : t('wb.task.quoteFailed'))
      }
      var openAsset = function (asset) {
        if (!openAssetInSidebar) {
          showFlash(t('wb.asset.openFailed'))
          return
        }
        var ok = false
        try { ok = openAssetInSidebar(asset) } catch (err) { ok = false }
        if (!ok) showFlash(t('wb.asset.openFailed'))
      }
      var handleSpaceSubmit = function (values) {
        var modal = spaceModal
        var editing = modal && modal.mode === 'edit'
        var payload = Object.assign({}, values || {})
        if (editing && modal.space && modal.space.id) payload.space_id = modal.space.id
        return runAction(editing ? 'space_update' : 'space_create', payload).then(function (result) {
          if (result && result.space_id) {
            if (editing) {
              setDetailSpaceId(result.space_id)
            } else {
              setDetailSpaceId(null)
              setSelectedTaskId(null)
            }
          }
          return result
        })
      }
      var handleContextSubmit = function (content) {
        if (!detailSpace) return Promise.reject(new Error(t('workbench.noSpaces')))
        return runAction('context_save', { space_id: detailSpace.id, content: content })
      }

      var titleRow = h('header', { className: 'dshDsp_wbTop' },
        h('div', { className: 'dshDsp_wbTopRow' },
          h('h1', { className: 'dshDsp_wbHeading' }, t('wb.mySpaces')),
          h('div', { className: 'dshDsp_wbTopActions' },
            h(WorkbenchMenu, {
              kind: 'more',
              label: t('wb.more'),
              buttonClass: 'dshDsp_wbIconBtn',
              triggerIcon: h(P.IconEllipsisOutlineRegular, { size: 16 }),
              items: [
                {
                  key: 'memory',
                  label: t('wb.memory') + ' · ' + memories.length,
                  icon: h(P.IconLayersOutlineRegular, { size: 14 }),
                  onSelect: function () { setLedgerModal('memory') },
                },
                {
                  key: 'reminders',
                  label: t('wb.reminders') + ' · ' + reminders.length,
                  icon: h(P.IconAlarmClockOutlineRegular, { size: 14 }),
                  onSelect: function () { setLedgerModal('reminders') },
                },
              ],
            }),
            h('button', {
              type: 'button',
              className: 'dshDsp_wbIconBtn',
              'data-dispatch-settings-trigger': 'true',
              'aria-label': t('settings.trigger'),
              title: t('settings.trigger'),
              onClick: function () { setSettingsOpen(true) },
            }, h(P.IconSettingsOutlineRegular, { size: 16 })),
            h('button', {
              type: 'button',
              className: 'dshDsp_wbIconBtn',
              'data-dispatch-refresh': 'true',
              'aria-label': t('workbench.refresh'),
              title: t('workbench.refresh'),
              disabled: loading,
              onClick: function () { load(true) },
            }, h(P.IconRefreshOutlineRegular, { size: 16 })),
            h('button', {
              type: 'button',
              className: 'dshDsp_wbIconBtn dshDsp_wbIconBtnAccent',
              'data-dispatch-new-space': 'true',
              'aria-label': t('workbench.newSpace'),
              title: t('workbench.newSpace'),
              onClick: function () { setSpaceModal({ mode: 'create' }) },
            }, h(P.IconPlusOutlineRegular, { size: 18 })),
          ),
        ),
      )

      var body
      if (selectedTask) {
        body = h('div', { className: 'dshDsp_wbScroll' },
          h('div', { className: 'dshDsp_wbTaskView', 'data-dispatch-task-view': selectedTask.id },
            h('div', { className: 'dshDsp_wbDetailTop' },
              h('button', {
                type: 'button',
                className: 'dshDsp_wbBackBtn',
                'data-dispatch-task-back': 'true',
                onClick: function () { setSelectedTaskId(null) },
              },
                h(P.IconChevronLeftOutlineRegular, { size: 16 }),
                h('span', null, detailSpace ? t('wb.backToDetail') : t('task.back')),
              ),
            ),
            h(TaskDetail, {
              task: selectedTask,
              t: t,
              labels: mdLabels,
              openSession: openSession,
              runAction: runAction,
            }),
          ),
        )
      } else if (detailSpace) {
        body = h('div', { className: 'dshDsp_wbScroll' },
          h(WbSpaceDetail, {
            space: detailSpace,
            tasks: tasksBySpace[detailSpace.id] || EMPTY,
            assets: assetsBySpace[detailSpace.id] || EMPTY,
            now: now,
            t: t,
            labels: mdLabels,
            tab: detailTab,
            onTabChange: setDetailTab,
            statusFilter: statusFilter,
            onStatusFilterChange: setStatusFilter,
            assetFilter: assetFilter,
            onAssetFilterChange: setAssetFilter,
            onBack: function () { setDetailSpaceId(null) },
            onEditSpace: function () { setSpaceModal({ mode: 'edit', space: detailSpace }) },
            onEditContext: function () { setContextOpen(true) },
            onOpenTask: function (task) { openTaskSession(task, true) },
            onOpenDetail: function (task) { openTaskDetail(task, true) },
            onQuote: quoteTask,
            onCopySession: copySession,
            onOpenAsset: openAsset,
            onOpenSession: openSession,
          }),
        )
      } else {
        var visibleSpaces = spaces.filter(function (space) {
          var needle = query.trim().toLowerCase()
          if (!needle) return true
          return String(space.name || '').toLowerCase().indexOf(needle) >= 0
        })
        var pinned = []
        var others = []
        visibleSpaces.forEach(function (space) {
          if (pinnedIds.indexOf(space.id) >= 0) pinned.push(space)
          else others.push(space)
        })
        var orderedSpaces = pinned.concat(others)
        var listBody
        if (error && !snapshot) {
          listBody = h(EmptyState, {
            icon: h(P.IconInfoOutlineRegular, { size: 28 }),
            title: t('workbench.loadFailed', { error: error }),
            hint: t('workbench.retry'),
          })
        } else if (!snapshot) {
          listBody = h('p', { className: 'dshDsp_quiet', 'data-dispatch-spaces-loading': 'true' }, t('wb.loadingSpaces'))
        } else if (spaces.length === 0) {
          listBody = h(EmptyState, {
            icon: h(P.IconLayersOutlineRegular, { size: 28 }),
            title: t('wb.spacesEmptyTitle'),
            hint: t('wb.spacesEmptyHint'),
          })
        } else if (orderedSpaces.length === 0) {
          listBody = h(EmptyState, {
            icon: h(P.IconSearchOutlineRegular, { size: 28 }),
            title: t('wb.searchEmptyTitle'),
            hint: t('wb.searchEmptyHint'),
          })
        } else {
          listBody = h('ul', { className: 'dshDsp_wbSpaceList', 'data-dispatch-space-list': 'true' }, orderedSpaces.map(function (space) {
            var spaceTasks = tasksBySpace[space.id] || EMPTY
            return h(WbSpaceRow, {
              key: space.id,
              space: space,
              tasks: spaceTasks,
              assets: assetsBySpace[space.id] || EMPTY,
              now: now,
              t: t,
              expanded: expandedIds.indexOf(space.id) >= 0,
              pinned: pinnedIds.indexOf(space.id) >= 0,
              progress: wbLatestProgress(space),
              collapsedGroups: collapsedGroups,
              expandedAssetGroups: expandedAssetGroups,
              onToggleExpand: function () { toggleExpand(space.id) },
              onToggleGroup: toggleGroup,
              onTogglePin: function () { togglePin(space.id) },
              onOpenDetail: function () { openDetail(space.id, 'tasks') },
              onOpenAssets: function () { openDetail(space.id, 'assets') },
              onOpenTask: function (task) { openTaskSession(task, false) },
              onOpenTaskDetail: function (task) { openTaskDetail(task, false) },
              onQuote: quoteTask,
              onCopySession: copySession,
              onOpenAsset: openAsset,
            })
          }))
        }
        body = h('div', { className: 'dshDsp_wbScroll' },
          h('div', { className: 'dshDsp_wbSearch' },
            h('span', { className: 'dshDsp_wbSearchIcon', 'aria-hidden': 'true' }, h(P.IconSearchOutlineRegular, { size: 16 })),
            h('input', {
              type: 'text',
              className: 'dshDsp_wbSearchInput',
              'data-dispatch-search-input': 'true',
              'aria-label': t('wb.searchLabel'),
              placeholder: t('wb.searchLabel'),
              value: query,
              onChange: function (event) { setQuery(event.target.value) },
            }),
            query
              ? h('button', {
                  type: 'button',
                  className: 'dshDsp_wbSearchClear',
                  'data-dispatch-search-clear': 'true',
                  'aria-label': t('wb.searchClear'),
                  title: t('wb.searchClear'),
                  onClick: function () { setQuery('') },
                }, h(P.IconCloseFillRegular, { size: 14 }))
              : null,
          ),
          snapshot
            ? h(WbActivityFeed, {
                entries: activity,
                count: activity.length,
                expanded: activityExpanded,
                onToggle: function () { setActivityExpanded(!activityExpanded) },
                spaces: spaces,
                spaceNames: spaceNames,
                now: now,
                t: t,
                onOpenTask: openActivityTask,
              })
            : null,
          listBody,
        )
      }

      var ledgerOpen = ledgerModal === 'memory' || ledgerModal === 'reminders'
      return h('div', { className: 'dshDsp_wb', 'data-dispatch-workbench': 'true' },
        titleRow,
        error && snapshot
          ? h('div', { className: 'dshDsp_loadError' },
              h('span', null, t('workbench.loadFailed', { error: error })),
              h(P.Button, { variant: 'ghost', size: 'sm', onClick: function () { load(true) } }, t('workbench.retry')),
            )
          : null,
        body,
        flash ? h('div', { className: 'dshDsp_wbFlash', role: 'status', 'data-dispatch-flash': 'true' }, flash) : null,
        spaceModal
          ? h(SpaceModal, {
              key: 'space-modal',
              open: true,
              mode: spaceModal.mode,
              initial: spaceModal.space || {},
              t: t,
              onClose: function () { setSpaceModal(null) },
              onSubmit: handleSpaceSubmit,
            })
          : null,
        contextOpen && detailSpace
          ? h(ContextModal, {
              key: 'context-modal',
              open: true,
              space: detailSpace,
              t: t,
              onClose: function () { setContextOpen(false) },
              onSubmit: handleContextSubmit,
            })
          : null,
        settingsOpen
          ? h(BunnySettingsModal, {
              key: 'settings-modal',
              open: true,
              t: t,
              onClose: function () { setSettingsOpen(false) },
              onSaved: function () { load(false); refreshModelInfo(true) },
            })
          : null,
        ledgerOpen
          ? h(P.Modal, {
              key: 'ledger-modal',
              open: true,
              onClose: function () { setLedgerModal(null) },
              title: ledgerModal === 'memory' ? t('wb.modal.memoryTitle') : t('wb.modal.remindersTitle'),
              closeLabel: t('action.close'),
              footer: h('div', { className: 'dshDsp_modalFooter' },
                h(P.Button, {
                  variant: 'outline',
                  size: 'sm',
                  'data-dispatch-ledger-close': 'true',
                  onClick: function () { setLedgerModal(null) },
                }, t('action.close')),
              ),
            }, h('div', { className: 'dshDsp_wbModalBody' },
              ledgerModal === 'memory'
                ? h(MemoryLedger, { memories: memories, t: t })
                : h(ReminderList, { reminders: reminders, t: t }),
            ))
          : null,
      )
    }

    function WorkbenchTabTitle(props) {
      return h(React.Fragment, null,
        h(BunnyGlyph, { size: 16, className: 'dshDsp_tabTitleIcon', tabMarker: true }),
        props.t('workbench.panel'),
      )
    }

    function LinkPreviewTitle(props) {
      var info = props.useTabInfo ? props.useTabInfo() : null
      var params = info && info.tab && info.tab.navigation ? info.tab.navigation.params : null
      var url = params && typeof params.url === 'string' ? params.url : ''
      var label = fileNameOfPath(url) || (params && (params.title || params.url))
      return label || props.t('wb.linkPreview.title')
    }

    function LinkPreviewBody(props) {
      var info = props.useTabInfo ? props.useTabInfo() : null
      var params = info && info.tab && info.tab.navigation ? info.tab.navigation.params : null
      var url = params && typeof params.url === 'string' ? params.url : ''
      var t = props.t
      return h('div', { className: 'dshDsp_linkPreview', 'data-dispatch-link-preview': 'true', 'data-url': url },
        h('div', { className: 'dshDsp_linkBar' },
          h('span', { className: 'dshDsp_linkUrl', title: url }, url || t('wb.linkPreview.empty')),
          url ? h('a', {
            className: 'dshDsp_linkOpen',
            href: url,
            target: '_blank',
            rel: 'noopener noreferrer',
            'data-dispatch-link-external': 'true',
          }, t('wb.linkPreview.openExternal')) : null,
        ),
        url ? h('iframe', {
          className: 'dshDsp_linkFrame',
          src: url,
          title: (params && params.title) || url,
          sandbox: 'allow-same-origin allow-scripts allow-forms allow-popups',
          referrerPolicy: 'no-referrer',
          'data-dispatch-link-frame': 'true',
        }) : null,
        h('p', { className: 'dshDsp_linkHint' }, t('wb.linkPreview.hint')),
      )
    }

    // Rabbit head, line-art. Geometry from Phosphor Icons "rabbit" (MIT License,
    // https://phosphoricons.com): 256px grid, fill-only outline so the line
    // weight stays as thin as the host's outline icons. Shared by the sidebar
    // row and the workbench tab title.
    function BunnyGlyph(props) {
      var size = props.size || 16
      return h('svg', {
        viewBox: '0 0 256 256', width: size, height: size, fill: 'currentColor',
        className: props.className, 'aria-hidden': 'true', focusable: 'false',
        'data-dispatch-workbench-tab-title': props.tabMarker ? 'true' : undefined,
      },
        h('path', { d: 'M112 164a12 12 0 1 1-12-12a12 12 0 0 1 12 12m44-12a12 12 0 1 0 12 12a12 12 0 0 0-12-12m60 36a52 52 0 0 1-88 37.52a52 52 0 1 1-71.28-75.72A71.6 71.6 0 0 1 63 129C44 91.1 32.53 40.76 45.64 19.08A22 22 0 0 1 65.06 8c14.12 0 26 11.89 36.44 36.36c6.22 14.62 10.85 31.32 14 44.74a71.8 71.8 0 0 1 25 0c3.13-13.42 7.76-30.12 14-44.74C164.9 19.89 176.82 8 190.94 8a22 22 0 0 1 19.42 11.08C223.47 40.76 212 91.1 193 129a71.6 71.6 0 0 1 6.26 20.76A51.77 51.77 0 0 1 216 188' +
          'm-60.11-94.37a71.7 71.7 0 0 1 26.88 19.64a218.5 218.5 0 0 0 14.83-46.19c3.49-18.13 3.15-33-.93-39.72a6 6 0 0 0-5.73-3.36c-6.61 0-14.52 9.7-21.72 26.62c-5.93 13.94-10.35 30.12-13.33 43.01m-82.66 19.64a71.7 71.7 0 0 1 26.88-19.64c-3-12.89-7.4-29.07-13.33-43C79.58 33.7 71.67 24 65.06 24a6 6 0 0 0-5.73 3.36C55.25 34.1 54.91 49 58.4 67.08a218.5 218.5 0 0 0 14.83 46.19' +
          'M200 188a35.87 35.87 0 0 0-13.34-28a8 8 0 0 1-2.92-5.45a56 56 0 0 0-111.48 0a8 8 0 0 1-2.92 5.45a36 36 0 1 0 47.28 54.21l-9.74-8.09a8 8 0 1 1 10.24-12.3L128 202.9l10.88-9.05a8 8 0 0 1 10.24 12.3l-9.74 8.09A36 36 0 0 0 200 188' }),
      )
    }

    function BunnyPanelIcon(props) {
      var size = props.size || 16
      var info = useModelInfo()
      var bunnyId = info && info.bunnySessionId ? String(info.bunnySessionId) : ''
      var hasPanelInfo = typeof props.usePanelInfo === 'function'
      var activePanelId = hasPanelInfo
        ? props.usePanelInfo(function (state) { return state ? state.activePanelId : null })
        : null
      var mainIsBunny = typeof props.useSessions === 'function'
        ? props.useSessions(function (state) {
            if (!bunnyId || !state || !state.byId) return false
            var row = state.byId[bunnyId]
            return !!(row && row.retainedBy && row.retainedBy.mainView > 0)
          })
        : false
      // Match the host panel rows: activePanelId mirrors PanelRow's usePanelInfo,
      // while mainView retention mirrors ui-session's current main Session.
      var active = props.active === true || (hasPanelInfo && activePanelId === null && mainIsBunny)
      var glyphRef = React.useRef(null)
      React.useEffect(function () {
        var glyph = glyphRef.current
        var button = glyph && glyph.closest ? glyph.closest('button') : null
        var wrapper = button && button.parentElement ? button.parentElement : null
        if (!button || !wrapper || !wrapper.classList) return
        var tokens = String(wrapper.className || '').split(/\s+/)
        var entryToken = ''
        for (var i = 0; i < tokens.length; i++) {
          var token = tokens[i]
          if (token.indexOf('panelEntry') >= 0 && token.indexOf('panelEntryWide') < 0 && token.indexOf('panelEntryActive') < 0) {
            entryToken = token
            break
          }
        }
        var activeClass = entryToken ? entryToken.replace('panelEntry', 'panelEntryActive') : ''
        if (active) {
          if (activeClass) wrapper.classList.add(activeClass)
          button.setAttribute('aria-current', 'page')
        } else {
          if (activeClass) wrapper.classList.remove(activeClass)
          if (button.getAttribute('aria-current') === 'page') button.removeAttribute('aria-current')
        }
      }, [active, props.active, activePanelId, size])
      return h('span', {
        ref: glyphRef,
        className: 'dshDsp_bunnyGlyph',
        'data-dispatch-bunny-entry': 'true',
        'data-dispatch-bunny-entry-active': active ? 'true' : undefined,
        'aria-hidden': 'true',
      }, h(BunnyGlyph, { size: size }))
    }

    function BunnyPanelRedirect(props) {
      React.useEffect(function () {
        var restore = function () {
          if (!props.restoreConversation) return
          try { props.restoreConversation() } catch (err) {
            console.error('[dsh-plugin-dispatch] restore conversation failed', err)
          }
        }
        try {
          if (props.collapseSidebar) props.collapseSidebar()
        } catch (err) {
          console.error('[dsh-plugin-dispatch] collapse sidebar failed', err)
        }
        Promise.resolve()
          .then(function () { return props.openBunny() })
          .then(function () { restore() }, function (err) {
            console.error('[dsh-plugin-dispatch] open Bunny failed', err)
            restore()
          })
      }, [])
      return h('div', { className: 'dshDsp_bunnyRedirect', 'data-dispatch-bunny-redirect': 'true' })
    }

    // -------------------------------------------------------------------------
    // Right-sidebar "all tabs" dropdown
    // -------------------------------------------------------------------------

    function findRightTabsFill() {
      if (typeof document === 'undefined') return null
      var panels = document.querySelectorAll('[data-sidebar-right-panel]')
      var panel = null
      for (var i = 0; i < panels.length; i++) {
        var candidate = panels[i]
        if (candidate.closest && candidate.closest('[hidden]')) continue
        panel = candidate
        break
      }
      if (!panel) return null
      var chrome = panel.querySelector('[data-dockkit-strip-chrome]')
      if (chrome && chrome.closest) {
        var strip = chrome.closest('[data-dockkit-strip]')
        var fillInChrome = strip ? strip.querySelector('[data-dockkit-strip-fill]') : null
        if (fillInChrome) return fillInChrome
      }
      return panel.querySelector('[data-dockkit-strip-fill]')
    }

    function readRightTabs() {
      var fill = findRightTabsFill()
      if (!fill || !fill.closest) return []
      var panel = fill.closest('[data-sidebar-right-panel]')
      if (!panel) return []
      var strip = fill.closest('[data-dockkit-strip]') || panel
      var nodes = strip.querySelectorAll('[data-dockkit-tab]')
      var out = []
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i]
        var id = node.getAttribute('data-dockkit-tab')
        if (!id) continue
        var titleEl = node.querySelector('[data-dockkit-tab-title]')
        var title = String((titleEl || node).textContent || '').replace(/\s+/g, ' ').trim()
        var paneEl = node.closest ? node.closest('[data-dockkit-pane]') : null
        out.push({
          id: id, title: title, selected: node.getAttribute('aria-selected') === 'true',
          paneId: paneEl ? (paneEl.getAttribute('data-dockkit-pane') || '') : '',
        })
      }
      return out
    }

    // File-type and task glyphs for the "all tabs" dropdown. Geometry from
    // Phosphor Icons (MIT License, https://phosphoricons.com), 256px grid,
    // fill-only single-path glyphs, matching the existing Phosphor rabbit.
    // File categories reuse the workbench asset row's `wbAssetKind` mapping.
    var PHOSPHOR_ICON_PATHS = {
      'chat-circle-dots': 'M140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128ZM84,116a12,12,0,1,0,12,12A12,12,0,0,0,84,116Zm88,0a12,12,0,1,0,12,12A12,12,0,0,0,172,116Zm60,12A104,104,0,0,1,79.12,219.82L45.07,231.17a16,16,0,0,1-20.24-20.24l11.35-34.05A104,104,0,1,1,232,128Zm-16,0A88,88,0,1,0,51.81,172.06a8,8,0,0,1,.66,6.54L40,216,77.4,203.53a7.85,7.85,0,0,1,2.53-.42,8,8,0,0,1,4,1.08A88,88,0,0,0,216,128Z',
      'file-md': 'M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40v72a8,8,0,0,0,16,0V40h88V88a8,8,0,0,0,8,8h48V224a8,8,0,0,0,16,0V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM144,144H128a8,8,0,0,0-8,8v56a8,8,0,0,0,8,8h16a36,36,0,0,0,0-72Zm0,56h-8V160h8a20,20,0,0,1,0,40Zm-40-48v56a8,8,0,0,1-16,0V177.38L74.55,196.59a8,8,0,0,1-13.1,0L48,177.38V208a8,8,0,0,1-16,0V152a8,8,0,0,1,14.55-4.59L68,178.05l21.45-30.64A8,8,0,0,1,104,152Z',
      'file-pdf': 'M224,152a8,8,0,0,1-8,8H192v16h16a8,8,0,0,1,0,16H192v16a8,8,0,0,1-16,0V152a8,8,0,0,1,8-8h32A8,8,0,0,1,224,152ZM92,172a28,28,0,0,1-28,28H56v8a8,8,0,0,1-16,0V152a8,8,0,0,1,8-8H64A28,28,0,0,1,92,172Zm-16,0a12,12,0,0,0-12-12H56v24h8A12,12,0,0,0,76,172Zm88,8a36,36,0,0,1-36,36H112a8,8,0,0,1-8-8V152a8,8,0,0,1,8-8h16A36,36,0,0,1,164,180Zm-16,0a20,20,0,0,0-20-20h-8v40h8A20,20,0,0,0,148,180ZM40,112V40A16,16,0,0,1,56,24h96a8,8,0,0,1,5.66,2.34l56,56A8,8,0,0,1,216,88v24a8,8,0,0,1-16,0V96H152a8,8,0,0,1-8-8V40H56v72a8,8,0,0,1-16,0ZM160,80h28.69L160,51.31Z',
      'file-image': 'M110.66,147.56a8,8,0,0,0-13.32,0L76.49,178.85l-9.76-15.18a8,8,0,0,0-13.46,0l-36,56A8,8,0,0,0,24,232H152a8,8,0,0,0,6.66-12.44ZM38.65,216,60,182.79l9.63,15a8,8,0,0,0,13.39.11l21-31.47L137.05,216Zm175-133.66-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40v88a8,8,0,0,0,16,0V40h88V88a8,8,0,0,0,8,8h48V216h-8a8,8,0,0,0,0,16h8a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160Z',
      'file-doc': 'M52,144H36a8,8,0,0,0-8,8v56a8,8,0,0,0,8,8H52a36,36,0,0,0,0-72Zm0,56H44V160h8a20,20,0,0,1,0,40Zm169.53-4.91a8,8,0,0,1,.25,11.31A30.06,30.06,0,0,1,200,216c-17.65,0-32-16.15-32-36s14.35-36,32-36a30.06,30.06,0,0,1,21.78,9.6,8,8,0,0,1-11.56,11.06A14.24,14.24,0,0,0,200,160c-8.82,0-16,9-16,20s7.18,20,16,20a14.24,14.24,0,0,0,10.22-4.66A8,8,0,0,1,221.53,195.09ZM128,144c-17.65,0-32,16.15-32,36s14.35,36,32,36,32-16.15,32-36S145.65,144,128,144Zm0,56c-8.82,0-16-9-16-20s7.18-20,16-20,16,9,16,20S136.82,200,128,200ZM48,120a8,8,0,0,0,8-8V40h88V88a8,8,0,0,0,8,8h48v16a8,8,0,0,0,16,0V88a8,8,0,0,0-2.34-5.66l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40v72A8,8,0,0,0,48,120ZM160,51.31,188.69,80H160Z',
      'file-txt': 'M48,120a8,8,0,0,0,8-8V40h88V88a8,8,0,0,0,8,8h48v16a8,8,0,0,0,16,0V88a8,8,0,0,0-2.34-5.66l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40v72A8,8,0,0,0,48,120ZM160,51.31,188.69,80H160Zm-5.49,105.34L137.83,180l16.68,23.35a8,8,0,0,1-13,9.3L128,193.76l-13.49,18.89a8,8,0,1,1-13-9.3L118.17,180l-16.68-23.35a8,8,0,1,1,13-9.3L128,166.24l13.49-18.89a8,8,0,0,1,13,9.3ZM92,152a8,8,0,0,1-8,8H72v48a8,8,0,0,1-16,0V160H44a8,8,0,0,1,0-16H84A8,8,0,0,1,92,152Zm128,0a8,8,0,0,1-8,8H200v48a8,8,0,0,1-16,0V160H172a8,8,0,0,1,0-16h40A8,8,0,0,1,220,152Z',
      'file-code': 'M181.66,146.34a8,8,0,0,1,0,11.32l-24,24a8,8,0,0,1-11.32-11.32L164.69,152l-18.35-18.34a8,8,0,0,1,11.32-11.32Zm-72-24a8,8,0,0,0-11.32,0l-24,24a8,8,0,0,0,0,11.32l24,24a8,8,0,0,0,11.32-11.32L91.31,152l18.35-18.34A8,8,0,0,0,109.66,122.34ZM216,88V216a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V40A16,16,0,0,1,56,24h96a8,8,0,0,1,5.66,2.34l56,56A8,8,0,0,1,216,88Zm-56-8h28.69L160,51.31Zm40,136V96H152a8,8,0,0,1-8-8V40H56V216H200Z',
      'link': 'M240,88.23a54.43,54.43,0,0,1-16,37L189.25,160a54.27,54.27,0,0,1-38.63,16h-.05A54.63,54.63,0,0,1,96,119.84a8,8,0,0,1,16,.45A38.62,38.62,0,0,0,150.58,160h0a38.39,38.39,0,0,0,27.31-11.31l34.75-34.75a38.63,38.63,0,0,0-54.63-54.63l-11,11A8,8,0,0,1,135.7,59l11-11A54.65,54.65,0,0,1,224,48,54.86,54.86,0,0,1,240,88.23ZM109,185.66l-11,11A38.41,38.41,0,0,1,70.6,208h0a38.63,38.63,0,0,1-27.29-65.94L78,107.31A38.63,38.63,0,0,1,144,135.71a8,8,0,0,0,16,.45A54.86,54.86,0,0,0,144,96a54.65,54.65,0,0,0-77.27,0L32,130.75A54.62,54.62,0,0,0,70.56,224h0a54.28,54.28,0,0,0,38.64-16l11-11A8,8,0,0,0,109,185.66Z',
      'file': 'M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Z',
    }

    var TABS_FILE_GLYPHS = {
      markdown: 'file-md',
      pdf: 'file-pdf',
      image: 'file-image',
      office: 'file-doc',
      text: 'file-txt',
      code: 'file-code',
      link: 'link',
      document: 'file',
    }

    function rightTabIconSpec(tab, meta) {
      if (tab.marker || (meta && meta.kind === BUNNY_TAB_KIND)) {
        return { type: 'workbench', kind: 'workbench', glyph: 'rabbit' }
      }
      var contentId = meta && meta.contentId ? String(meta.contentId) : ''
      var kind = meta && meta.kind ? String(meta.kind) : ''
      if (kind === 'subagentchat' || taskSessionIdFromTabContent(contentId)) {
        return { type: 'task', kind: 'task', glyph: 'chat-circle-dots' }
      }
      var fileKind = 'document'
      if (kind === LINK_TAB_KIND || kind === 'browser' || /^https?:\/\//i.test(contentId)) {
        fileKind = 'link'
      } else {
        var fileName = fileNameOfResource(contentId) || tab.title || ''
        fileKind = wbAssetKind(fileName)
      }
      return { type: 'file', kind: fileKind, glyph: TABS_FILE_GLYPHS[fileKind] || 'file' }
    }

    function TabsMenuIcon(props) {
      var spec = props.spec
      if (!spec) return null
      if (spec.type === 'workbench') {
        return h('span', {
          className: 'dshDsp_tabsMenuIcon',
          'data-dispatch-tab-menu-icon': 'workbench',
          'data-icon-type': 'workbench',
          'data-kind': 'workbench',
          'aria-hidden': 'true',
        }, h(BunnyGlyph, { size: 16 }))
      }
      var path = PHOSPHOR_ICON_PATHS[spec.glyph]
      if (!path) return null
      return h('span', {
        className: 'dshDsp_tabsMenuIcon',
        'data-dispatch-tab-menu-icon': spec.type,
        'data-icon-type': spec.type,
        'data-kind': spec.kind,
        'aria-hidden': 'true',
      }, h('svg', {
        viewBox: '0 0 256 256', width: 16, height: 16, fill: 'currentColor',
        'aria-hidden': 'true', focusable: 'false', 'data-phosphor-icon': spec.glyph,
      }, h('path', { d: path })))
    }

    function AllTabsMenuRow(props) {
      var t = props.t
      var tab = props.tab
      var label = tab.title ? tab.title : t('wb.tabsMenu.untitled')
      var meta = props.getTabMeta ? props.getTabMeta(tab.id) : null
      var iconSpec = rightTabIconSpec(tab, meta)
      var actionState = React.useState(false)
      var actionOpen = actionState[0]
      var setActionOpen = actionState[1]
      var menuInfo = props.getTabMenu ? props.getTabMenu(tab.id, tab.paneId) : null
      var actionItems = []
      var hasMenu = !!(menuInfo && (menuInfo.close || (menuInfo.all && menuInfo.all.length > 0)))
      if (hasMenu) {
        actionItems.push({ id: 'close', label: t('wb.tabsMenu.close'), disabled: menuInfo.close === false })
        actionItems.push({ id: 'others', label: t('wb.tabsMenu.closeOthers'), disabled: !menuInfo.all || menuInfo.all.length === 0 })
        if (menuInfo.right && menuInfo.right.length > 0) {
          actionItems.push({ id: 'right', label: t('wb.tabsMenu.closeRight') })
        }
      }
      React.useEffect(function () {
        if (!actionOpen) return undefined
        function onPointerDown(event) {
          var target = event.target
          if (target && target.closest && target.closest('.dshDsp_tabsActionList')) event.stopPropagation()
        }
        function onKeyDown(event) {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          setActionOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        window.addEventListener('keydown', onKeyDown, true)
        return function () {
          document.removeEventListener('pointerdown', onPointerDown, true)
          window.removeEventListener('keydown', onKeyDown, true)
        }
      }, [actionOpen])
      function handleAction(id) {
        setActionOpen(false)
        if (props.runTabAction) props.runTabAction(id, tab.id, tab.paneId)
      }
      var moreButton = h('button', {
        type: 'button',
        className: 'dshDsp_tabsMenuRowMore',
        'data-dispatch-tab-menu-trigger': tab.id,
        'aria-label': t('wb.tabsMenu.actions') + ': ' + label,
        'aria-haspopup': 'menu',
        'aria-expanded': actionOpen ? 'true' : 'false',
        disabled: actionItems.length === 0,
        onClick: function (event) {
          event.preventDefault()
          event.stopPropagation()
          if (actionItems.length === 0) return
          setActionOpen(function (value) { return !value })
        },
      }, h(P.IconEllipsisOutlineRegular, { size: 14 }))
      return h('div', {
        className: 'dshDsp_tabsMenuRow',
        'data-dispatch-tab-row': tab.id,
        'data-selected': tab.selected ? 'true' : undefined,
        'data-actions-open': actionOpen ? 'true' : undefined,
      },
        h('button', {
          type: 'button',
          role: 'menuitem',
          className: 'dshDsp_tabsMenuRowMain',
          'data-dispatch-tab-select': tab.id,
          'aria-current': tab.selected ? 'page' : undefined,
          onClick: function (event) {
            event.stopPropagation()
            setActionOpen(false)
            if (props.closeMenu) props.closeMenu()
            if (props.focusTab) props.focusTab(tab.id)
          },
        }, h(TabsMenuIcon, { spec: iconSpec }), h('span', { className: 'dshDsp_tabsMenuRowLabel' }, label)),
        h(P.Menu, {
          open: actionOpen && actionItems.length > 0,
          onClose: function () { setActionOpen(false) },
          onSelect: handleAction,
          items: actionItems,
          align: 'end',
          side: 'bottom',
          portal: true,
          autoFocus: true,
          className: 'dshDsp_tabsActionAnchor',
          listClassName: 'dshDsp_tabsActionList',
          anchor: moreButton,
        }),
      )
    }

    function AllTabsMenuOverlay(props) {
      var t = props.t
      var openState = React.useState(false)
      var open = openState[0]
      var setOpen = openState[1]
      var targetState = React.useState(null)
      var target = targetState[0]
      var setTarget = targetState[1]
      var tabsState = React.useState([])
      var tabs = tabsState[0]
      var setTabs = tabsState[1]
      var signatureRef = React.useRef('')

      React.useEffect(function () {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
        var frame = null
        var raf = typeof requestAnimationFrame === 'function'
        function sync() {
          frame = null
          var nextTarget = findRightTabsFill()
          setTarget(function (prev) { return prev === nextTarget ? prev : nextTarget })
          var list = readRightTabs()
          var sig = JSON.stringify(list)
          if (sig !== signatureRef.current) {
            signatureRef.current = sig
            setTabs(list)
          }
        }
        function schedule() {
          if (frame !== null) return
          frame = raf ? requestAnimationFrame(sync) : setTimeout(sync, 16)
        }
        sync()
        var observer = new MutationObserver(schedule)
        observer.observe(document.body, {
          subtree: true, childList: true, characterData: true, attributes: true,
          attributeFilter: ['aria-selected', 'hidden', 'data-sidebar-right-open', 'data-sidebar-right-session'],
        })
        return function () {
          observer.disconnect()
          if (frame !== null) {
            if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
            else clearTimeout(frame)
          }
        }
      }, [])

      React.useEffect(function () {
        if (!target && open) setOpen(false)
      }, [target, open])

      if (!ReactDOM || typeof ReactDOM.createPortal !== 'function' || !target) return null

      var items = []
      var rows = null
      if (tabs.length === 0) {
        items.push({ type: 'label', id: 'empty', text: t('wb.tabsMenu.empty') })
      } else {
        rows = tabs.map(function (tab) {
          return h(AllTabsMenuRow, {
            key: tab.id,
            tab: tab,
            t: t,
            focusTab: props.focusTab,
            closeMenu: function () { setOpen(false) },
            getTabMenu: props.getTabMenu,
            getTabMeta: props.getTabMeta,
            runTabAction: props.runTabAction,
          })
        })
      }

      var menu = h(P.Menu, {
        open: open,
        onClose: function () { setOpen(false) },
        items: items,
        children: rows,
        selection: 'fill',
        align: 'end',
        side: 'bottom',
        portal: true,
        autoFocus: true,
        className: 'dshDsp_tabsMenuAnchor',
        listClassName: 'dshDsp_tabsMenuList',
        anchor: h(P.Tooltip, { label: t('wb.tabsMenu.label'), side: 'bottom', delayMs: 500 },
          h('button', {
            type: 'button',
            className: 'dshDsp_tabsMenuBtn',
            'data-dispatch-all-tabs': 'true',
            'aria-label': t('wb.tabsMenu.label'),
            'aria-haspopup': 'menu',
            'aria-expanded': open ? 'true' : 'false',
            onClick: function () { setOpen(function (value) { return !value }) },
          }, h(P.IconFlatListOutlineRegular, { size: 15 }))
        ),
      })
      return ReactDOM.createPortal(menu, target)
    }

    // -------------------------------------------------------------------------
    // Plugin apply
    // -------------------------------------------------------------------------

    function apply(ctx) {
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: zh, en: en })
      }, 'dsh-plugin-dispatch: dictionaries')
      var t = ctx.locale.bind(NS)
      var store = createStore()
      ctx.effect(function () {
        return function () { store.dispose() }
      }, 'dsh-plugin-dispatch: store')
      ctx.effect(function () {
        return guardSidebarRight(ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null))
      }, 'dsh-plugin-dispatch: sidebar right tab guards')
      ctx.effect(function () {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined' || !document.body) return undefined
        var scheduled = null
        var lastStrip = null
        var lastSelected = null
        function findBunnyTab() {
          var panels = document.querySelectorAll('[data-sidebar-right-panel]')
          for (var i = 0; i < panels.length; i += 1) {
            if (panels[i].closest && panels[i].closest('[hidden]')) continue
            var tabs = panels[i].querySelectorAll('[data-dockkit-tab]')
            for (var j = 0; j < tabs.length; j += 1) {
              if (tabs[j].querySelector('[data-dispatch-workbench-tab-title]')) return tabs[j]
            }
          }
          return null
        }
        function jump(strip, left) {
          if (Math.abs(strip.scrollLeft - left) < 0.5) return
          strip.style.scrollBehavior = 'auto'
          strip.scrollLeft = left
          strip.style.removeProperty('scroll-behavior')
        }
        function alignActiveTab() {
          scheduled = null
          var bunny = findBunnyTab()
          if (!bunny) {
            lastStrip = null
            lastSelected = null
            return
          }
          var strip = bunny.closest ? bunny.closest('[data-dockkit-strip-tabs]') : null
          if (!strip) return
          var active = strip.querySelector('[data-dockkit-tab][aria-selected="true"]')
          var activeId = active ? active.getAttribute('data-dockkit-tab') : null
          var remounted = strip !== lastStrip
          if (!remounted && activeId === lastSelected) return
          lastStrip = strip
          lastSelected = activeId
          if (active === bunny) {
            jump(strip, 0)
            return
          }
          if (!active) return
          var bunnyWidth = bunny.getBoundingClientRect().width
          var slot = bunny.nextElementSibling
          var gap = slot && !slot.hasAttribute('data-dockkit-tab') ? slot.getBoundingClientRect().width : 4
          var stripRect = strip.getBoundingClientRect()
          var activeRect = active.getBoundingClientRect()
          var activeWidth = activeRect.width
          if (bunnyWidth + gap + activeWidth > strip.clientWidth + 0.5) return
          var activeContentLeft = activeRect.left - stripRect.left + strip.scrollLeft
          var upper = activeContentLeft - (bunnyWidth + gap)
          var lower = activeContentLeft + activeWidth - strip.clientWidth
          if (upper < lower) return
          var leftNow = activeRect.left - stripRect.left
          var rightNow = activeRect.right - stripRect.left
          if (leftNow >= bunnyWidth + gap - 0.5 && rightNow <= strip.clientWidth + 0.5) return
          var pad = parseFloat(getComputedStyle(strip).scrollPaddingLeft)
          if (!isFinite(pad) || pad < 0) pad = 0
          var target = strip.scrollLeft
          if (activeContentLeft < strip.scrollLeft + pad) target = activeContentLeft - pad
          else if (activeContentLeft + activeWidth > strip.scrollLeft + strip.clientWidth - pad) target = activeContentLeft + activeWidth - (strip.clientWidth - pad)
          target = Math.max(lower, Math.min(upper, target))
          var maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth)
          target = Math.max(0, Math.min(maxScroll, target))
          jump(strip, target)
        }
        function schedule() {
          if (scheduled !== null) return
          scheduled = setTimeout(alignActiveTab, 0)
        }
        var observer = new MutationObserver(schedule)
        observer.observe(document.body, {
          subtree: true, childList: true, attributes: true,
          attributeFilter: ['aria-selected', 'hidden', 'data-sidebar-right-open'],
        })
        schedule()
        return function () {
          observer.disconnect()
          if (scheduled !== null) clearTimeout(scheduled)
        }
      }, 'dsh-plugin-dispatch: right tab strip scroll align')
      ctx.slots.inject('conversation.input.right', function () {
        return ctx.slots.register({
          name: 'conversation.input.right',
          id: 'dsh-plugin-dispatch-model-seat',
          order: 50,
          label: 'Bunny model',
          locale: NS,
        }, ComposerModelSeat)
      })

      ctx.inject(['sessionPanelActivities'], function (scope) {
        scope.effect(function () {
          return scope.sessionPanelActivities.register({
            id: 'dispatch-tasks',
            order: 260,
            title: function () { return t('section.title') },
            observe: function (sessionId) {
              var key = String(sessionId)
              var cachedTasks
              var cachedRevision = -1
              var cachedItems = EMPTY
              return {
                getSnapshot: function () {
                  var tasks = store.getTasks(key)
                  var revision = ctx.locale.getSnapshot().revision
                  if (tasks !== cachedTasks || revision !== cachedRevision) {
                    cachedTasks = tasks
                    cachedRevision = revision
                    cachedItems = tasks.map(function (task) { return toActivityItem(task, t) })
                  }
                  return cachedItems
                },
                subscribe: function (listener) {
                  var offStore = store.watch(key, listener)
                  var offLocale = ctx.locale.subscribe(listener)
                  return function () {
                    offStore()
                    offLocale()
                  }
                },
              }
            },
          })
        }, 'dsh-plugin-dispatch: activity')
      })

      // Open a task/review session as a right-sidebar chat tab so the main
      // conversation keeps showing the Bunny assistant session. Uses the host's
      // built-in `subagentchat` resource tab, which renders any Session (root or
      // child) alongside the current one and owns its own close button.
      function taskSessionAddress(sessionId) {
        return 'dsh-resource://subagentchat/session/' + encodeURIComponent(String(sessionId))
      }

      function openSessionInSidebar(sessionId) {
        if (!sessionId) return false
        try { refreshModelInfo(false) } catch (err) {}
        var sidebar = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null)
        if (!sidebar || typeof sidebar.openResource !== 'function') {
          console.error('[dsh-plugin-dispatch] sidebarRight.openResource unavailable')
          return false
        }
        try {
          sidebar.openResource(taskSessionAddress(sessionId), {
            kind: 'subagentchat',
            destination: 'sidebar',
          })
          return true
        } catch (err) {
          console.error('[dsh-plugin-dispatch] open task session in right sidebar failed', err)
          return false
        }
      }

      function openSession(sessionId) {
        openSessionInSidebar(sessionId)
      }

      function fileResourceAddress(sessionId, path) {
        var normalized = String(path || '').replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')
        var encoded = normalized.split('/').map(function (segment) {
          return encodeURIComponent(segment).replace(/%3A/gi, ':')
        }).join('/')
        return 'dsh-resource://file/session/' + encodeURIComponent(String(sessionId)) + '/' + encoded
      }

      function openAssetInSidebar(asset) {
        if (!asset) return false
        var sidebar = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null)
        if (!sidebar) return false
        var path = String(asset.resolvedPath || asset.path || '')
        if (!path) return false
        try {
          if (/^https?:\/\//i.test(path)) {
            if (typeof sidebar.openTab !== 'function') return false
            var registry = typeof ctx.get === 'function' ? ctx.get('sidebarRightTabs') : null
            var hasBrowser = !!(registry && typeof registry.get === 'function' && registry.get('browser') !== undefined)
            if (hasBrowser) {
              sidebar.openTab('browser', { params: { url: path } })
            } else {
              sidebar.openTab(LINK_TAB_KIND, { params: { url: path, title: fileNameOfPath(path) || asset.name || path } })
            }
            return true
          }
          var mounted = sidebar.mounted && typeof sidebar.mounted.getSnapshot === 'function' ? sidebar.mounted.getSnapshot() : null
          var sessionId = asset.taskSessionId || (/^session-/.test(String(asset.sessionId || '')) ? asset.sessionId : '') || mounted || bunnySessionId
          if (!sessionId || typeof sidebar.openResource !== 'function') return false
          sidebar.openResource(fileResourceAddress(sessionId, path))
          return true
        } catch (err) {
          console.error('[dsh-plugin-dispatch] open asset failed', err)
          return false
        }
      }

      function quoteTaskToComposer(task) {
        if (!task) return false
        var sidebar = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null)
        var mounted = sidebar && sidebar.mounted && typeof sidebar.mounted.getSnapshot === 'function' ? sidebar.mounted.getSnapshot() : null
        var sessionId = mounted || bunnySessionId
        if (!sessionId) return false
        var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : null)
        if (!sessions || typeof sessions.scope !== 'function') return false
        var scope = sessions.scope(sessionId)
        if (!scope || typeof scope.get !== 'function') return false
        var conversation = scope.get('conversation')
        if (!conversation || !conversation.input || typeof conversation.input.for !== 'function') return false
        var input = conversation.input.for(scope)
        if (!input || typeof input.insertQuote !== 'function') return false
        var ok = input.insertQuote(wbTaskQuoteText(task, t))
        if (ok && typeof input.focus === 'function') input.focus()
        return !!ok
      }

      function focusRightTab(tabId) {
        var sidebar = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null)
        if (!sidebar || typeof sidebar.focus !== 'function') return false
        try {
          sidebar.focus(tabId)
          return true
        } catch (err) {
          console.error('[dsh-plugin-dispatch] focus right tab failed', err)
          return false
        }
      }

      function sidebarRightRawService() {
        var sidebar = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null)
        return rawClientService(sidebar)
      }

      function resolvedRightPaneId(tabId, paneId) {
        if (paneId) return paneId
        if (typeof document === 'undefined' || !tabId) return ''
        var nodes = document.querySelectorAll('[data-dockkit-tab]')
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i].getAttribute('data-dockkit-tab') === tabId) {
            var pane = nodes[i].closest ? nodes[i].closest('[data-dockkit-pane]') : null
            return pane ? (pane.getAttribute('data-dockkit-pane') || '') : ''
          }
        }
        return ''
      }

      function getRightTabMeta(tabId) {
        var raw = sidebarRightRawService()
        var sessionId = raw && raw.mounted && typeof raw.mounted.getSnapshot === 'function' ? raw.mounted.getSnapshot() : null
        if (!raw || !sessionId || !tabId || typeof raw.tabsIn !== 'function') return null
        try {
          var tabs = raw.tabsIn(sessionId) || []
          for (var i = 0; i < tabs.length; i++) {
            var tab = tabs[i]
            if (tab && String(tab.id) === String(tabId)) {
              return { kind: String(tab.kind || ''), contentId: String(tab.contentId || '') }
            }
          }
        } catch (err) {
          console.error('[dsh-plugin-dispatch] read right tab meta failed', err)
        }
        return null
      }

      function getRightTabMenu(tabId, paneId) {
        var raw = sidebarRightRawService()
        var sessionId = raw && raw.mounted && typeof raw.mounted.getSnapshot === 'function' ? raw.mounted.getSnapshot() : null
        var resolvedPaneId = resolvedRightPaneId(tabId, paneId)
        if (!raw || !sessionId || !resolvedPaneId || typeof raw.menuTabs !== 'function') return null
        try {
          var info = raw.menuTabs(sessionId, resolvedPaneId, tabId)
          if (!info) return null
          return {
            close: info.close !== false,
            all: Array.isArray(info.all) ? info.all.slice() : [],
            right: Array.isArray(info.right) ? info.right.slice() : [],
          }
        } catch (err) {
          console.error('[dsh-plugin-dispatch] read right tab menu failed', err)
          return null
        }
      }

      function closeRightTabsByIds(raw, sessionId, paneId, anchorTabId, ids) {
        if (!Array.isArray(ids)) return
        for (var i = 0; i < ids.length; i++) {
          var id = ids[i]
          var latest = raw.menuTabs(sessionId, paneId, anchorTabId)
          if (latest && Array.isArray(latest.all) && latest.all.indexOf(id) >= 0) {
            raw.closeIn(sessionId, id)
          }
        }
      }

      function runRightTabAction(action, tabId, paneId) {
        var raw = sidebarRightRawService()
        var sessionId = raw && raw.mounted && typeof raw.mounted.getSnapshot === 'function' ? raw.mounted.getSnapshot() : null
        var resolvedPaneId = resolvedRightPaneId(tabId, paneId)
        if (!raw || !sessionId || !resolvedPaneId || typeof raw.menuTabs !== 'function' || typeof raw.closeIn !== 'function') return false
        try {
          var info = raw.menuTabs(sessionId, resolvedPaneId, tabId)
          if (!info) return false
          if (action === 'close') {
            if (info.close) raw.closeIn(sessionId, tabId)
            return true
          }
          if (action === 'others') {
            closeRightTabsByIds(raw, sessionId, resolvedPaneId, tabId, info.all)
            return true
          }
          if (action === 'right') {
            closeRightTabsByIds(raw, sessionId, resolvedPaneId, tabId, info.right)
            return true
          }
        } catch (err) {
          console.error('[dsh-plugin-dispatch] right tab menu action failed', err)
        }
        return false
      }

      function collapseLeftSidebar() {
        try {
          if (typeof document !== 'undefined' && document.querySelector('[data-sidebar-collapsed]')) return false
          var layout = ctx.get('layout') || ctx.layout
          if (!layout || typeof layout.toggleSidebar !== 'function') return false
          layout.toggleSidebar()
          return true
        } catch (err) {
          console.error('[dsh-plugin-dispatch] collapse left sidebar failed', err)
          return false
        }
      }

      var injected = {
        readTasks: function (sessionId) { return store.getTasks(String(sessionId)) },
        watchTasks: function (sessionId, listener) { return store.watch(String(sessionId), listener) },
        openSession: openSession,
      }

      // -----------------------------------------------------------------------
      // Global unique Bunny main conversation
      // -----------------------------------------------------------------------

      var bunnySessionId = null
      var bunnyInfoPromise = null
      var bunnyEnsurePromise = null
      var workbenchWatcher = null

      function sleep(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms) })
      }

      function loadBunnyId() {
        if (bunnySessionId) return Promise.resolve(bunnySessionId)
        if (bunnyInfoPromise) return bunnyInfoPromise
        bunnyInfoPromise = fetch(API_BUNNY, { credentials: 'same-origin', headers: { accept: 'application/json' } })
          .then(function (response) { return response.ok ? response.json() : null })
          .then(function (data) {
            if (data && data.ok === true && typeof data.sessionId === 'string' && data.sessionId) {
              bunnySessionId = data.sessionId
            }
            return bunnySessionId
          })
          .catch(function () { return bunnySessionId })
          .then(function (id) {
            bunnyInfoPromise = null
            return id
          })
        return bunnyInfoPromise
      }

      function ensureBunnyOnHost() {
        if (bunnyEnsurePromise) return bunnyEnsurePromise
        bunnyEnsurePromise = fetch(API_ACTIONS, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ action: 'bunny_ensure' }),
        })
          .then(function (response) {
            return response.json()
              .catch(function () { return { ok: false, error: 'HTTP ' + response.status } })
              .then(function (data) {
                if (!response.ok || !data || data.ok !== true) {
                  throw new Error((data && data.error) || ('HTTP ' + response.status))
                }
                var sid = data.result && data.result.sessionId
                if (!sid) throw new Error('bunny_ensure returned no sessionId')
                bunnySessionId = String(sid)
                return bunnySessionId
              })
          })
          .then(function (id) {
            bunnyEnsurePromise = null
            return id
          }, function (err) {
            bunnyEnsurePromise = null
            throw err
          })
        return bunnyEnsurePromise
      }

      function waitForSessionListed(sessionId) {
        var attempts = 0
        function step() {
          return Promise.resolve()
            .then(function () {
              return ctx.sessions && typeof ctx.sessions.refresh === 'function' ? ctx.sessions.refresh() : null
            })
            .catch(function () {})
            .then(function () {
              var snap = ctx.sessions && ctx.sessions.list ? ctx.sessions.list.getSnapshot() : null
              if (snap && snap.byId && snap.byId[sessionId]) return true
              attempts += 1
              if (attempts >= 30) return false
              return sleep(120).then(step)
            })
        }
        return step().then(function (found) {
          if (!found) throw new Error('Bunny 会话尚未出现在会话列表中')
        })
      }

      function waitForWorkspaceMembership(sessionId) {
        var workspaces = ctx.get('workspaces')
        if (!workspaces || !workspaces.list || typeof workspaces.list.getSnapshot !== 'function') return Promise.resolve(true)
        var attempts = 0
        function check() {
          var snap = workspaces.list.getSnapshot()
          var items = snap && Array.isArray(snap.items) ? snap.items : []
          for (var i = 0; i < items.length; i++) {
            var ids = items[i] && Array.isArray(items[i].sessionIds) ? items[i].sessionIds : []
            if (ids.indexOf(sessionId) >= 0) return true
          }
          attempts += 1
          if (attempts >= 25) return Promise.resolve(false)
          return sleep(100).then(check)
        }
        return Promise.resolve().then(check)
      }

      function openBunny() {
        return ensureBunnyOnHost()
          .then(function (sessionId) {
            return waitForSessionListed(sessionId).then(function () { return sessionId })
          })
          .then(function (sessionId) {
            return waitForWorkspaceMembership(sessionId).then(function () { return sessionId })
          })
          .then(function (sessionId) {
            if (!ctx.uiWorkspace || typeof ctx.uiWorkspace.openSession !== 'function') {
              throw new Error('uiWorkspace.openSession unavailable')
            }
            ctx.uiWorkspace.openSession(sessionId)
            if (workbenchWatcher) workbenchWatcher.arm(sessionId)
            try { refreshModelInfo(true) } catch (err) {}
            return sessionId
          })
      }

      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: BUNNY_TAB_ID,
          kind: BUNNY_TAB_KIND,
          title: function () { return t('workbench.panel') },
        })
      }, 'dsh-plugin-dispatch: workbench tab type')

      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: LINK_TAB_ID,
          kind: LINK_TAB_KIND,
          multiple: true,
          title: function () { return t('wb.linkPreview.title') },
        })
      }, 'dsh-plugin-dispatch: link preview tab type')

      ctx.effect(function () {
        var disposed = false
        var timer = null
        var pendingSid = null
        var attempts = 0

        function clearTimer() {
          if (timer !== null) {
            clearTimeout(timer)
            timer = null
          }
        }
        function hasWorkbenchTab(sessionId) {
          var tabs = []
          try { tabs = ctx.sidebarRight.tabsIn(sessionId) || [] } catch (err) { tabs = [] }
          for (var i = 0; i < tabs.length; i++) {
            if (tabs[i] && tabs[i].kind === BUNNY_TAB_KIND) return true
          }
          return false
        }
        function tick(sessionId) {
          timer = null
          if (disposed) return
          if (ctx.sidebarRight.mounted.getSnapshot() !== sessionId) {
            attempts += 1
            if (attempts < 25) timer = setTimeout(function () { tick(sessionId) }, 100)
            return
          }
          if (hasWorkbenchTab(sessionId)) return
          try {
            ctx.sidebarRight.openTab(BUNNY_TAB_KIND)
            return
          } catch (err) {
            attempts += 1
            if (attempts < 60) timer = setTimeout(function () { tick(sessionId) }, 100)
          }
        }
        function arm(sessionId) {
          if (disposed || !sessionId) return
          if (bunnySessionId === null) {
            loadBunnyId().then(function (id) {
              if (disposed) return
              if (id && id === sessionId) arm(sessionId)
            })
            return
          }
          if (sessionId !== bunnySessionId) {
            clearTimer()
            pendingSid = null
            return
          }
          clearTimer()
          pendingSid = sessionId
          attempts = 0
          tick(sessionId)
        }
        var unsubscribe = ctx.sidebarRight.mounted.subscribe(function () {
          arm(ctx.sidebarRight.mounted.getSnapshot())
        })
        workbenchWatcher = { arm: arm }
        loadBunnyId().then(function (id) {
          if (disposed) return
          if (id) arm(ctx.sidebarRight.mounted.getSnapshot())
        })
        return function () {
          disposed = true
          clearTimer()
          workbenchWatcher = null
          try { unsubscribe() } catch (err) {}
        }
      }, 'dsh-plugin-dispatch: bunny workbench')

      // Right-side collapsible Bunny workbench panel.
      ctx.slots.inject('sidebar.right.pane.tab', function () {
        return ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: BUNNY_TAB_ID,
          locale: NS,
          inject: function () { return { openSession: openSession, quoteTask: quoteTaskToComposer, openAsset: openAssetInSidebar } },
        }, WorkbenchPage)
      })
      ctx.slots.inject('sidebar.right.pane.tab.title', function () {
        return ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: BUNNY_TAB_ID,
          locale: NS,
        }, WorkbenchTabTitle)
      })
      // Link preview tab body/title for non-desktop profiles where the host's
      // `browser` type is disabled (web profiles keep it off by default).
      ctx.slots.inject('sidebar.right.pane.tab', function () {
        return ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: LINK_TAB_ID,
          locale: NS,
        }, LinkPreviewBody)
      })
      ctx.slots.inject('sidebar.right.pane.tab.title', function () {
        return ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: LINK_TAB_ID,
          locale: NS,
        }, LinkPreviewTitle)
      })
      // Task sessions open in the host's built-in `subagentchat` tab type,
      // whose chip title normally follows the host session title (the LLM-
      // generated title or the first-prompt fallback). Shadow that title seat
      // by the host type id without touching the body: task sessions take the
      // task title from the workbench record, other subagent chats keep the
      // original captured title.
      ctx.slots.inject('sidebar.right.pane.tab.title', function () {
        return ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: HOST_SUBAGENT_CHAT_TAB_ID,
          priority: -1,
        }, TaskSessionTabTitle)
      })
      // File preview tabs keep the host's file-type sheet icon and always show
      // the decoded filename (with extension), never a path, asset label or
      // report heading; fall back to the host's captured title when the
      // resource address carries no filename.
      ctx.slots.inject('sidebar.right.pane.tab.title', function () {
        return ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: HOST_TEXT_PREVIEW_TAB_ID,
          priority: -1,
        }, AssetTabTitle)
      })

      // Left sidebar Bunny entry: a panel-list row above 插件/自动化任务, plus
      // a redirect main panel that runs openBunny and returns to the conversation.
      ctx.slots.inject('sidebar.panellist', function () {
        return ctx.slots.register({
          name: 'sidebar.panellist',
          id: BUNNY_PANEL_ID,
          order: -10,
          locale: NS,
          label: function () { return t('wb.sidebarEntry') },
        }, BunnyPanelIcon)
      })
      ctx.slots.inject('main', function () {
        return ctx.slots.register({
          name: 'main',
          key: BUNNY_PANEL_ID,
          inject: function () {
            return {
              openBunny: openBunny,
              collapseSidebar: collapseLeftSidebar,
              restoreConversation: function () {
                var layout = ctx.get('layout') || ctx.layout
                if (!layout || typeof layout.selectPanel !== 'function') return
                layout.selectPanel(null)
              },
            }
          },
        }, BunnyPanelRedirect)
      })

      // Right-sidebar "all tabs" dropdown: a frame overlay entry portals the
      // trigger into the host strip's stable fill element and lists the
      // strip's tabs (same order/titles) through the host Menu.
      ctx.slots.inject('shell.overlay', function () {
        return ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-plugin-dispatch-all-tabs',
          locale: NS,
          inject: function () { return { focusTab: focusRightTab, getTabMenu: getRightTabMenu, getTabMeta: getRightTabMeta, runTabAction: runRightTabAction } },
        }, AllTabsMenuOverlay)
      })

      // Original session panel activity detail content.
      ctx.slots.inject('conversation.session.panel.activity.item.content', function () {
        return ctx.slots.register({
          name: 'conversation.session.panel.activity.item.content',
          key: 'dispatch-tasks',
          locale: NS,
          inject: function () { return injected },
        }, TaskDetailPanel)
      })
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
  meta: function () {
    return {
      stylesheets: {
        'lib/dispatch.css': {
          text: function () { return CSS },
        },
      },
    }
  },
})

})()
