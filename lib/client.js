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
  '.dshDsp_wb{display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}',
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
  '.dshDsp_tabTitleIcon{margin-right:5px;vertical-align:-2px}',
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
].join('')

window.__ModuleLoader__.load({
  id: 'dsh-plugin-dispatch',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    var React = require('react')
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
      'task.meta.rework': '返工 / 重试',
      'hover.model': '模型：{model}',
      'hover.session': '任务会话：{session}',
      'hover.reply': '最新回报：{reply}',
      'hover.conclusion': '结案：{conclusion}',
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
      'settings.main.syncHint': '修改后会同步到 Bunny 主对话后续轮次；在输入框里选模型也会写回这里。',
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
      'task.meta.rework': 'Rework / retry',
      'hover.model': 'Model: {model}',
      'hover.session': 'Task session: {session}',
      'hover.reply': 'Latest report: {reply}',
      'hover.conclusion': 'Conclusion: {conclusion}',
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
      'settings.main.syncHint': 'Changes apply to subsequent turns of the Bunny main conversation; picking a model in the composer also updates this setting.',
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
    }

    var inject = ['slots', 'locale', 'sessions', 'sidebarRight', 'sidebarRightTabs', 'uiWorkspace']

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
          return 'warning'
        case 'task.failed':
        case 'task.interrupted':
        case 'task.stopped':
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

    function selectionDisplay(catalog, selection) {
      if (!selection) return ''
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
      return effortName ? modelName + ' · ' + effortName : modelName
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
            report.error ? h('p', { className: 'dshDsp_error' }, report.error) : null,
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
                report.error ? h('p', { key: 'error', className: 'dshDsp_error' }, report.error) : null,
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

    function WorkbenchPage(props) {
      var t = props.t
      var openSession = props.openSession
      var snapState = React.useState(null)
      var snapshot = snapState[0]
      var setSnapshot = snapState[1]
      var errState = React.useState('')
      var error = errState[0]
      var setError = errState[1]
      var loadingState = React.useState(true)
      var loading = loadingState[0]
      var setLoading = loadingState[1]
      var spaceState = React.useState(null)
      var selectedSpaceId = spaceState[0]
      var setSelectedSpaceId = spaceState[1]
      var taskState = React.useState(null)
      var selectedTaskId = taskState[0]
      var setSelectedTaskId = taskState[1]
      var tabState = React.useState('tasks')
      var tab = tabState[0]
      var setTab = tabState[1]
      var spaceModalState = React.useState(null)
      var spaceModal = spaceModalState[0]
      var setSpaceModal = spaceModalState[1]
      var contextOpenState = React.useState(false)
      var contextOpen = contextOpenState[0]
      var setContextOpen = contextOpenState[1]
      var settingsOpenState = React.useState(false)
      var settingsOpen = settingsOpenState[0]
      var setSettingsOpen = settingsOpenState[1]
      var lastJson = React.useRef('')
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
            var json = JSON.stringify(data)
            if (json !== lastJson.current) {
              lastJson.current = json
              setSnapshot(data)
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
        }
      }, [load])

      var spaces = snapshot && Array.isArray(snapshot.spaces) ? snapshot.spaces : EMPTY
      var tasks = snapshot && Array.isArray(snapshot.tasks) ? snapshot.tasks : EMPTY
      var activity = snapshot && Array.isArray(snapshot.activity) ? snapshot.activity : EMPTY
      var memories = snapshot && Array.isArray(snapshot.memories) ? snapshot.memories : EMPTY
      var reminders = snapshot && Array.isArray(snapshot.reminders) ? snapshot.reminders : EMPTY
      var summary = snapshot && snapshot.summary ? snapshot.summary : null

      var selectedSpace = null
      for (var i = 0; i < spaces.length; i++) {
        if (spaces[i].id === selectedSpaceId) { selectedSpace = spaces[i]; break }
      }
      if (!selectedSpace && spaces.length > 0) selectedSpace = spaces[0]
      var activeSpaceId = selectedSpace ? selectedSpace.id : null

      React.useEffect(function () {
        if (spaces.length === 0) {
          if (selectedSpaceId !== null) setSelectedSpaceId(null)
          return
        }
        var exists = false
        for (var j = 0; j < spaces.length; j++) {
          if (spaces[j].id === selectedSpaceId) { exists = true; break }
        }
        if (!exists) {
          setSelectedSpaceId(spaces[0].id)
          setSelectedTaskId(null)
        }
      }, [spaces, selectedSpaceId])

      var spaceTasks = activeSpaceId
        ? tasks.filter(function (task) { return task.spaceId === activeSpaceId })
        : EMPTY

      var selectedTask = null
      for (var k = 0; k < spaceTasks.length; k++) {
        if (spaceTasks[k].id === selectedTaskId) { selectedTask = spaceTasks[k]; break }
      }

      var spaceActivity = activeSpaceId
        ? activity.filter(function (entry) { return entry.spaceId === activeSpaceId })
        : EMPTY

      var mdLabels = React.useMemo(function () {
        return {
          code: { copyLabel: t('common.copy'), copiedLabel: t('common.copied') },
          footnotes: t('common.footnotes'),
        }
      }, [t])

      var selectSpace = function (id) {
        setSelectedSpaceId(id)
        setSelectedTaskId(null)
        setTab('tasks')
      }
      var selectTask = function (id) {
        setSelectedTaskId(id)
        setTab('tasks')
      }
      var openActivityTask = function (entry) {
        if (!entry || !entry.taskId) return
        if (entry.spaceId) setSelectedSpaceId(entry.spaceId)
        setSelectedTaskId(entry.taskId)
        setTab('tasks')
      }
      var handleSpaceSubmit = function (values) {
        var modal = spaceModal
        var editing = modal && modal.mode === 'edit'
        var payload = Object.assign({}, values || {})
        if (editing && modal.space && modal.space.id) payload.space_id = modal.space.id
        return runAction(editing ? 'space_update' : 'space_create', payload).then(function (result) {
          if (result && result.space_id) {
            setSelectedSpaceId(result.space_id)
            setSelectedTaskId(null)
            setTab('tasks')
          }
          return result
        })
      }
      var handleContextSubmit = function (content) {
        if (!selectedSpace) return Promise.reject(new Error(t('workbench.noSpaces')))
        return runAction('context_save', { space_id: selectedSpace.id, content: content })
      }

      var header = h('header', { className: 'dshDsp_wbHead' },
        h('div', { className: 'dshDsp_wbHeading' },
          h('div', { className: 'dshDsp_wbTitleRow' },
            h('h1', { className: 'dshDsp_wbTitle' }, t('workbench.title')),
            snapshot && snapshot.generatedAt ? h('span', { className: 'dshDsp_wbUpdated' }, t('workbench.updatedAt', { time: formatTime(snapshot.generatedAt) })) : null,
          ),
          h('p', { className: 'dshDsp_wbSub' },
            summary
              ? t('workbench.summary', { spaces: summary.spaces || 0, tasks: summary.tasks || 0, running: summary.running || 0 })
              : t('workbench.subtitle'),
          ),
        ),
        h('div', { className: 'dshDsp_wbActions' },
          h(P.Button, {
            variant: 'outline',
            size: 'sm',
            icon: h(P.IconSettingsOutlineRegular, { size: 16 }),
            'data-dispatch-settings-trigger': 'true',
            'aria-label': t('settings.trigger'),
            title: t('settings.trigger'),
            onClick: function () { setSettingsOpen(true) },
          }, t('settings.trigger')),
          h(P.Button, {
            variant: 'primary',
            size: 'sm',
            icon: h(P.IconPlusOutlineRegular, { size: 16 }),
            'data-dispatch-new-space': 'true',
            onClick: function () { setSpaceModal({ mode: 'create' }) },
          }, t('workbench.newSpace')),
          h(P.Button, {
            variant: 'outline',
            size: 'sm',
            icon: h(P.IconRefreshOutlineRegular, { size: 16 }),
            'data-dispatch-refresh': 'true',
            disabled: loading,
            onClick: function () { load(true) },
          }, t('workbench.refresh')),
        ),
      )

      var body
      if (error && !snapshot) {
        body = h(EmptyState, {
          icon: h(P.IconInfoOutlineRegular, { size: 28 }),
          title: t('workbench.loadFailed', { error: error }),
          hint: t('workbench.loadFailed', { error: error }),
        })
      } else if (!snapshot) {
        body = h(EmptyState, {
          icon: h(P.IconChecklistOutlineRegular, { size: 28 }),
          title: t('workbench.loading'),
          hint: '',
        })
      } else if (spaces.length === 0) {
        body = h('div', { className: 'dshDsp_mainCol' },
          h(EmptyState, {
            icon: h(P.IconLayersOutlineRegular, { size: 28 }),
            title: t('workbench.noSpaces'),
            hint: t('workbench.noSpacesHint'),
          }),
        )
      } else {
        var tabItems = [
          { value: 'tasks', label: t('tab.tasks') + ' · ' + spaceTasks.length, id: 'dshDspTabTasks', panelId: 'dshDspPanelTasks' },
          { value: 'brief', label: t('tab.brief'), id: 'dshDspTabBrief', panelId: 'dshDspPanelBrief' },
          { value: 'activity', label: t('tab.activity') + ' · ' + spaceActivity.length, id: 'dshDspTabActivity', panelId: 'dshDspPanelActivity' },
          { value: 'memory', label: t('tab.memory') + ' · ' + memories.length, id: 'dshDspTabMemory', panelId: 'dshDspPanelMemory' },
          { value: 'reminders', label: t('tab.reminders') + ' · ' + reminders.length, id: 'dshDspTabReminders', panelId: 'dshDspPanelReminders' },
        ]
        var tabContent
        if (tab === 'brief') {
          tabContent = h(SpaceBrief, { space: selectedSpace, t: t, labels: mdLabels, onEditContext: function () { setContextOpen(true) } })
        } else if (tab === 'activity') {
          tabContent = h(ActivityFeed, { entries: spaceActivity, t: t, onOpenTask: openActivityTask })
        } else if (tab === 'memory') {
          tabContent = h(MemoryLedger, { memories: memories, t: t })
        } else if (tab === 'reminders') {
          tabContent = h(ReminderList, { reminders: reminders, t: t })
        } else if (selectedTask) {
          tabContent = h('div', { className: 'dshDsp_detailView' },
            h('div', { className: 'dshDsp_detailBar' },
              h(P.Button, {
                variant: 'ghost',
                size: 'sm',
                icon: h(P.IconChevronLeftOutlineRegular, { size: 16 }),
                'data-dispatch-task-back': 'true',
                onClick: function () { setSelectedTaskId(null) },
              }, t('task.back')),
            ),
            h(TaskDetail, {
              task: selectedTask,
              t: t,
              labels: mdLabels,
              openSession: openSession,
              runAction: runAction,
            }),
          )
        } else {
          tabContent = h(TaskList, {
            tasks: spaceTasks,
            selectedTaskId: null,
            onSelect: selectTask,
            t: t,
          })
        }

        var tabButtons = tabItems.map(function (item) {
          var active = tab === item.value
          return h('button', {
            key: item.value,
            type: 'button',
            role: 'tab',
            id: item.id,
            className: 'dshDsp_tabBtn',
            'aria-controls': item.panelId,
            'aria-selected': active ? 'true' : 'false',
            'data-dispatch-tab': item.value,
            'data-active': active ? 'true' : 'false',
            onClick: function () { setTab(item.value) },
          }, item.label)
        })

        var mainCol = h('main', { className: 'dshDsp_mainCol', 'data-dispatch-space': selectedSpace.id },
          h('div', { className: 'dshDsp_spaceHead' },
            h('div', { className: 'dshDsp_spaceHeadTop' },
              h('h2', { className: 'dshDsp_spaceTitle' }, selectedSpace.name || selectedSpace.id),
              h('div', { className: 'dshDsp_spaceTags' },
                h(P.Button, {
                  variant: 'outline',
                  size: 'sm',
                  icon: h(P.IconEditOutlineRegular, { size: 14 }),
                  'data-dispatch-edit-space': 'true',
                  onClick: function () { setSpaceModal({ mode: 'edit', space: selectedSpace }) },
                }, t('space.edit')),
              ),
            ),
            selectedSpace.goal ? h('p', { className: 'dshDsp_spaceDesc' }, selectedSpace.goal) : null,
            selectedSpace.project ? h('p', { className: 'dshDsp_spaceProj' }, t('space.project', { project: selectedSpace.project })) : null,
            h('div', { className: 'dshDsp_spaceMetaRow' },
              selectedSpace.queuedCount > 0 ? h(P.Tag, { tone: 'neutral' }, t('space.queued', { count: selectedSpace.queuedCount })) : null,
              selectedSpace.runningCount > 0 ? h(P.Tag, { tone: 'info' }, t('space.running', { count: selectedSpace.runningCount })) : null,
              selectedSpace.awaitingCount > 0 ? h(P.Tag, { tone: 'warning' }, t('space.awaiting', { count: selectedSpace.awaitingCount })) : null,
              h(P.Tag, { tone: 'outline' }, t('space.taskCount', { count: selectedSpace.taskCount || 0 })),
            ),
          ),
          h('div', { className: 'dshDsp_tabsWrap', role: 'tablist', 'aria-label': t('tab.label') }, tabButtons),
          h('div', {
            className: 'dshDsp_mainScroll',
            id: 'dshDspPanel' + tab.charAt(0).toUpperCase() + tab.slice(1),
            role: 'tabpanel',
            'aria-labelledby': 'dshDspTab' + tab.charAt(0).toUpperCase() + tab.slice(1),
            'data-dispatch-tab-panel': tab,
          }, tabContent),
        )

        body = h(React.Fragment, null,
          h(SpaceBar, {
            spaces: spaces,
            selectedSpaceId: activeSpaceId,
            onSelect: selectSpace,
            t: t,
          }),
          mainCol,
        )
      }

      return h('div', { className: 'dshDsp_wb', 'data-dispatch-workbench': 'true' },
        header,
        error && snapshot
          ? h('div', { className: 'dshDsp_loadError' },
              h('span', null, t('workbench.loadFailed', { error: error })),
              h(P.Button, { variant: 'ghost', size: 'sm', onClick: function () { load(true) } }, t('workbench.retry')),
            )
          : null,
        body,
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
        contextOpen && selectedSpace
          ? h(ContextModal, {
              key: 'context-modal',
              open: true,
              space: selectedSpace,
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
              onSaved: function () { load(false) },
            })
          : null,
      )
    }

    function WorkbenchTabTitle(props) {
      return h(React.Fragment, null,
        h(P.IconLayersOutlineRegular, { size: 14, className: 'dshDsp_tabTitleIcon' }),
        props.t('workbench.panel'),
      )
    }

    function BunnyEntryLayer(props) {
      var t = props.t
      var wide = props.wide === true
      var busyState = React.useState(false)
      var busy = busyState[0]
      var setBusy = busyState[1]
      var errState = React.useState('')
      var error = errState[0]
      var setError = errState[1]
      var onClick = function () {
        if (busy) return
        setBusy(true)
        setError('')
        Promise.resolve()
          .then(function () { return props.openBunny() })
          .catch(function (err) {
            var message = String(err && err.message ? err.message : err)
            setError(message)
            console.error('[dsh-plugin-dispatch] open Bunny failed', err)
          })
          .then(function () { setBusy(false) })
      }
      var icon = wide ? h(P.IconSparkleMedium, { size: 14 }) : h(P.IconSparkleRegular, { size: 18 })
      return h('div', { className: 'dshDsp_bunnySlot', 'data-dispatch-bunny-slot': 'true', 'data-wide': wide ? 'true' : 'false' },
        props.children,
        h('button', {
          type: 'button',
          className: 'dshDsp_bunnyBtn',
          'data-dispatch-bunny-entry': 'true',
          'aria-label': t('bunny.entryTitle'),
          title: error ? t('bunny.openFailed', { error: error }) : t('bunny.entryTitle'),
          disabled: busy,
          onClick: onClick,
        }, icon, wide ? h('span', { className: 'dshDsp_bunnyLabel' }, t('bunny.entry')) : null),
      )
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

      function openSession(sessionId) {
        var workspace = ctx.get('uiWorkspace')
        if (!workspace || typeof workspace.openSession !== 'function') return
        try {
          workspace.openSession(sessionId)
        } catch (err) {
          console.error('[dsh-plugin-dispatch] openSession failed', err)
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
          inject: function () { return { openSession: openSession } },
        }, WorkbenchPage)
      })
      ctx.slots.inject('sidebar.right.pane.tab.title', function () {
        return ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: BUNNY_TAB_ID,
          locale: NS,
        }, WorkbenchTabTitle)
      })

      // Left sidebar Bunny entry (HOC layer keeps the New Session button).
      ctx.slots.inject('sidebar.session.action', function () {
        return ctx.slots.register({
          name: 'sidebar.session.action',
          id: 'dispatch-bunny-entry',
          order: 10,
          locale: NS,
          inject: function () { return { openBunny: openBunny } },
        }, BunnyEntryLayer)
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
