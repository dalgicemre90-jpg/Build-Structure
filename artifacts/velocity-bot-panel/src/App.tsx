import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  Command,
  Database,
  Filter,
  Gamepad2,
  Gauge,
  Loader2,
  Menu,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Server as ServerIcon,
  Settings2,
  SquareTerminal,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import {
  getGetOverviewQueryKey,
  getListLogsQueryKey,
  getListServersQueryKey,
  useCreateServer,
  useDeleteServer,
  useGetOverview,
  useHealthCheck,
  useListLogs,
  useListServers,
  useSendServerCommand,
  useStartServer,
  useStopServer,
  useUpdateServer,
  type Server,
  type ServerInput,
} from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();
type Notice = { kind: 'success' | 'error' | 'info'; text: string };
type ServerFormState = {
  name: string;
  host: string;
  port: string;
  username: string;
  authType: 'offline' | 'microsoft';
  version: string;
  authPassword: string;
  autoReconnect: boolean;
};

const emptyServerForm: ServerFormState = {
  name: '',
  host: '',
  port: '25565',
  username: '',
  authType: 'offline',
  version: '',
  authPassword: '',
  autoReconnect: true,
};

const style = `
  :root {
    --ink: #17232c;
    --muted: #6d7d84;
    --paper: #f2f6f4;
    --panel: #fbfdfb;
    --line: #d9e3df;
    --navy: #182b34;
    --navy-2: #223b45;
    --lime: #b9df58;
    --lime-dark: #50721d;
    --amber: #dfa24b;
    --coral: #c96c5d;
    --sky: #72b9bd;
    --shadow: 0 12px 35px rgba(30, 58, 65, .08);
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink); font-family: "Avenir Next", "Trebuchet MS", sans-serif; }
  button, input, select { font: inherit; }
  button { cursor: pointer; }
  button:disabled { cursor: not-allowed; opacity: .52; }
  .ops-app { min-height: 100vh; display: flex; background: var(--paper); }
  .sidebar { width: 246px; flex: 0 0 246px; background: var(--navy); color: #d9e9e5; min-height: 100vh; padding: 27px 16px 18px; display: flex; flex-direction: column; position: sticky; top: 0; height: 100vh; }
  .brand { display: flex; align-items: center; gap: 11px; padding: 0 11px 30px; }
  .brand-mark { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--lime); color: var(--navy); box-shadow: 0 0 0 5px rgba(185, 223, 88, .11); }
  .brand-name { color: #eff7ef; font-weight: 800; letter-spacing: -.04em; font-size: 16px; }
  .brand-sub { display: block; margin-top: 2px; color: #8aa1a0; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; }
  .nav-label { padding: 0 12px 9px; color: #7e9999; text-transform: uppercase; letter-spacing: .13em; font-size: 10px; font-weight: 700; }
  .nav { display: grid; gap: 5px; }
  .nav-button { display: flex; align-items: center; gap: 11px; border: 0; width: 100%; color: #a7bfbc; background: transparent; border-radius: 9px; padding: 11px 12px; font-size: 13px; text-align: left; transition: background .18s, color .18s, transform .18s; }
  .nav-button:hover { background: rgba(215, 242, 213, .08); color: #eef9e9; transform: translateX(2px); }
  .nav-button.active { background: var(--navy-2); color: var(--lime); box-shadow: inset 3px 0 var(--lime); }
  .sidebar-spacer { flex: 1; }
  .connection-box { background: #203943; border: 1px solid #33515a; border-radius: 12px; padding: 13px; margin: 10px 5px 15px; }
  .connection-row { display: flex; align-items: center; gap: 7px; font-size: 11px; color: #dbe9e2; }
  .pulse-dot { width: 7px; height: 7px; background: var(--lime); border-radius: 99px; box-shadow: 0 0 0 4px rgba(185, 223, 88, .12); }
  .connection-meta { padding: 8px 0 0 14px; color: #819a9a; font-size: 10px; line-height: 1.45; }
  .user-box { display: flex; align-items: center; gap: 9px; border-top: 1px solid #31505a; padding: 17px 8px 0; }
  .avatar { width: 28px; height: 28px; display: grid; place-items: center; background: #dbad61; color: #2b3535; border-radius: 50%; font-weight: 800; font-size: 11px; }
  .user-title { font-size: 12px; color: #edf6ef; font-weight: 700; }
  .user-meta { color: #819a9a; font-size: 10px; margin-top: 2px; }
  .main { flex: 1; min-width: 0; }
  .topbar { height: 73px; border-bottom: 1px solid var(--line); background: rgba(251, 253, 251, .84); backdrop-filter: blur(12px); display: flex; align-items: center; justify-content: space-between; padding: 0 clamp(18px, 3.1vw, 45px); position: sticky; top: 0; z-index: 20; }
  .mobile-menu { display: none; }
  .crumb { display: flex; align-items: center; gap: 9px; color: var(--muted); font-size: 12px; }
  .crumb strong { color: var(--ink); font-size: 13px; }
  .top-actions { display: flex; align-items: center; gap: 9px; }
  .icon-button { border: 1px solid var(--line); background: var(--panel); color: #658087; width: 35px; height: 35px; border-radius: 8px; display: grid; place-items: center; transition: border .18s, color .18s, background .18s; }
  .icon-button:hover { color: var(--ink); border-color: #abc2bb; background: #f0f7ef; }
  .refreshing svg { animation: spin 1s linear infinite; }
  .workspace { max-width: 1500px; margin: 0 auto; padding: clamp(22px, 3.2vw, 45px) clamp(18px, 3.1vw, 45px) 50px; }
  .eyebrow { color: var(--lime-dark); text-transform: uppercase; letter-spacing: .19em; font-size: 10px; font-weight: 800; }
  .page-intro { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 29px; }
  .page-title { margin: 7px 0 7px; font-size: clamp(26px, 3vw, 38px); letter-spacing: -.06em; line-height: 1.08; font-weight: 800; }
  .page-description { color: var(--muted); margin: 0; font-size: 13px; line-height: 1.5; }
  .primary-button { border: 1px solid #9fc43e; background: var(--lime); color: #25361d; border-radius: 8px; height: 40px; padding: 0 15px; display: inline-flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 800; transition: transform .18s, box-shadow .18s, background .18s; box-shadow: 0 3px 0 #91b73c; white-space: nowrap; }
  .primary-button:hover { transform: translateY(-1px); box-shadow: 0 5px 0 #91b73c; background: #c6e86b; }
  .secondary-button { border: 1px solid var(--line); background: var(--panel); color: #4e6870; border-radius: 8px; height: 38px; padding: 0 12px; display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 700; transition: background .18s, border .18s; }
  .secondary-button:hover { background: #edf5ef; border-color: #b5cbc2; color: var(--ink); }
  .notice { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-radius: 9px; padding: 11px 13px; margin: -10px 0 22px; font-size: 12px; animation: appear .25s ease-out; }
  .notice.success { background: #e6f2ce; border: 1px solid #c7df93; color: #46611e; }
  .notice.error { background: #f9e7e3; border: 1px solid #e7bcb2; color: #8d4338; }
  .notice.info { background: #e0eff0; border: 1px solid #bedadb; color: #3c6d72; }
  .metrics-grid { display: grid; grid-template-columns: 1.15fr repeat(4, 1fr); gap: 12px; margin-bottom: 30px; }
  .metric-card { min-height: 112px; border: 1px solid var(--line); background: var(--panel); padding: 17px 18px; border-radius: 11px; position: relative; overflow: hidden; box-shadow: 0 3px 11px rgba(34, 68, 67, .025); }
  .metric-card.primary { background: var(--navy); color: #eaf5eb; border-color: var(--navy); }
  .metric-card.primary:after { content: ""; position: absolute; width: 125px; height: 125px; right: -45px; top: -43px; border: 1px solid rgba(185,223,88,.25); border-radius: 50%; box-shadow: 0 0 0 17px rgba(185,223,88,.04), 0 0 0 35px rgba(185,223,88,.035); }
  .metric-label { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--muted); font-weight: 700; }
  .primary .metric-label { color: #9fb5ad; }
  .metric-number { margin-top: 15px; font-size: 31px; line-height: 1; letter-spacing: -.07em; font-weight: 800; }
  .metric-note { color: #8a9b9a; font-size: 10px; margin-top: 9px; }
  .metric-icon { position: absolute; right: 15px; top: 17px; color: #b7c9c2; }
  .primary .metric-icon { color: var(--lime); }
  .section-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: 13px; }
  .section-title { margin: 0; font-size: 15px; letter-spacing: -.025em; font-weight: 800; }
  .section-caption { color: var(--muted); font-size: 11px; }
  .servers-toolbar { display: flex; gap: 8px; align-items: center; margin-bottom: 13px; }
  .search-wrap { position: relative; flex: 1; }
  .search-wrap svg { position: absolute; left: 12px; top: 11px; color: #8ba09f; }
  .search-input, .form-input, .form-select { width: 100%; border: 1px solid var(--line); background: var(--panel); border-radius: 8px; color: var(--ink); outline: none; transition: border .18s, box-shadow .18s; }
  .search-input { height: 38px; padding: 0 12px 0 34px; font-size: 12px; }
  .search-input:focus, .form-input:focus, .form-select:focus { border-color: #a8c76b; box-shadow: 0 0 0 3px rgba(185,223,88,.16); }
  .filter-button { height: 38px; border: 1px solid var(--line); background: var(--panel); border-radius: 8px; padding: 0 11px; color: #5d767b; display: flex; gap: 7px; align-items: center; font-size: 12px; font-weight: 700; }
  .filter-button.active { background: #e7f1d5; border-color: #c7dc95; color: #587321; }
  .server-layout { display: grid; grid-template-columns: minmax(0, 1.58fr) minmax(310px, .78fr); gap: 22px; align-items: start; }
  .server-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .server-card { border: 1px solid var(--line); background: var(--panel); border-radius: 11px; padding: 17px; min-width: 0; transition: transform .2s, box-shadow .2s, border .2s; animation: appear .3s ease-out both; }
  .server-card:hover { transform: translateY(-2px); box-shadow: var(--shadow); border-color: #bfcec6; }
  .server-top { display: flex; justify-content: space-between; gap: 9px; }
  .server-identity { display: flex; gap: 10px; min-width: 0; }
  .server-glyph { width: 36px; height: 36px; flex: 0 0 36px; border-radius: 9px; display: grid; place-items: center; background: #e5f0df; color: #597b28; }
  .server-name { margin: 0; font-size: 14px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .server-address { color: var(--muted); font-family: "IBM Plex Mono", "SFMono-Regular", monospace; font-size: 10px; margin-top: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .server-menu { color: #91a4a0; border: 0; background: transparent; padding: 3px; }
  .server-menu:hover { color: var(--ink); }
  .status-pill { display: inline-flex; align-items: center; gap: 6px; border-radius: 99px; padding: 5px 8px; font-size: 10px; line-height: 1; font-weight: 800; white-space: nowrap; }
  .status-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
  .status-connected { color: #527b26; background: #e7f3d4; }
  .status-connecting { color: #9a691f; background: #fff2d9; }
  .status-stopped { color: #6f8080; background: #e8efed; }
  .status-disconnected, .status-error { color: #9b493d; background: #fae5e0; }
  .server-details { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; border-top: 1px solid #e6eeea; margin-top: 16px; padding-top: 13px; }
  .detail-label { color: #8b9b9a; text-transform: uppercase; letter-spacing: .11em; font-size: 9px; font-weight: 700; }
  .detail-value { color: #40565c; font-size: 11px; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .server-error { color: #a44f43; font-size: 10px; background: #fff1ee; border-radius: 6px; padding: 7px 8px; margin-top: 12px; line-height: 1.35; }
  .card-actions { display: flex; gap: 7px; margin-top: 16px; }
  .card-action { height: 32px; border-radius: 7px; border: 1px solid var(--line); background: #f6faf7; color: #557079; display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-size: 11px; font-weight: 800; padding: 0 10px; flex: 1; }
  .card-action:hover { background: #eaf3e8; border-color: #bdd0c0; color: #344d52; }
  .card-action.start { background: var(--lime); border-color: #a9cb4d; color: #34461d; }
  .card-action.start:hover { background: #c9e96b; }
  .card-action.stop { color: #8e4a42; }
  .command-panel { border: 1px solid var(--line); background: var(--navy); color: #eaf5eb; border-radius: 11px; padding: 19px; position: sticky; top: 93px; overflow: hidden; }
  .command-panel:before { content: ""; position: absolute; top: 0; right: 0; width: 130px; height: 130px; background: radial-gradient(circle, rgba(185,223,88,.16), transparent 68%); pointer-events: none; }
  .command-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; position: relative; }
  .command-kicker { color: var(--lime); text-transform: uppercase; letter-spacing: .17em; font-size: 9px; font-weight: 800; }
  .command-title { font-size: 17px; letter-spacing: -.04em; font-weight: 800; margin: 6px 0 0; }
  .command-server { display: flex; align-items: center; gap: 7px; color: #afc4bd; font-family: "IBM Plex Mono", monospace; font-size: 10px; margin-top: 9px; }
  .command-server .pulse-dot { width: 6px; height: 6px; }
  .command-select { border: 1px solid #41606a; background: #213a43; color: #dcebe2; border-radius: 7px; padding: 7px 8px; font-size: 11px; outline: none; max-width: 130px; }
  .command-form { margin-top: 28px; position: relative; }
  .command-input-wrap { display: flex; align-items: center; gap: 9px; border: 1px solid #41606a; background: #203941; border-radius: 8px; padding: 0 10px; transition: border .18s; }
  .command-input-wrap:focus-within { border-color: #9fcb4d; }
  .command-prompt { color: var(--lime); font-family: monospace; font-size: 14px; }
  .command-input { border: 0; outline: 0; background: transparent; color: #eef7ed; height: 41px; width: 100%; min-width: 0; font-family: "IBM Plex Mono", monospace; font-size: 11px; }
  .command-input::placeholder { color: #718d91; }
  .send-button { border: 0; background: var(--lime); color: #33461e; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 6px; }
  .send-button:hover { background: #c9e96b; }
  .command-hint { color: #789196; font-size: 10px; margin: 9px 1px 0; }
  .command-result { border-radius: 7px; margin-top: 14px; padding: 9px 10px; font-size: 11px; line-height: 1.4; }
  .command-result.success { background: rgba(185,223,88,.14); color: #d3ee9b; border: 1px solid rgba(185,223,88,.24); }
  .command-result.error { background: rgba(201,108,93,.17); color: #f0b1a5; border: 1px solid rgba(201,108,93,.32); }
  .quick-commands { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 16px; }
  .quick-command { border: 1px solid #3b5963; color: #a8c0bb; background: transparent; border-radius: 5px; padding: 6px 8px; font-family: monospace; font-size: 10px; }
  .quick-command:hover { border-color: var(--lime); color: var(--lime); }
  .below-grid { display: grid; grid-template-columns: minmax(0, 1.58fr) minmax(310px, .78fr); gap: 22px; margin-top: 31px; }
  .activity-card, .health-card { border: 1px solid var(--line); background: var(--panel); border-radius: 11px; padding: 18px; }
  .activity-list { display: grid; margin-top: 12px; }
  .activity-row { display: flex; gap: 10px; padding: 11px 0; border-top: 1px solid #e7efeb; align-items: flex-start; }
  .activity-marker { width: 26px; height: 26px; display: grid; place-items: center; border-radius: 7px; flex: 0 0 26px; }
  .marker-success { background: #e8f3d5; color: #5f852a; }
  .marker-error { background: #fae5e1; color: #a64f43; }
  .marker-warning { background: #fff1d8; color: #9b6c26; }
  .marker-info { background: #e1f0f0; color: #4c7d80; }
  .activity-message { color: #496067; font-size: 11px; line-height: 1.45; }
  .activity-time { color: #95a5a2; font-size: 10px; margin-top: 4px; }
  .health-card { background: #e9f2e6; border-color: #d0dfca; }
  .health-title-row { display: flex; align-items: center; justify-content: space-between; }
  .health-title { margin: 0; font-size: 14px; font-weight: 800; }
  .health-status { color: #527326; background: #d4e9b4; padding: 5px 8px; border-radius: 99px; font-size: 10px; font-weight: 800; }
  .health-copy { color: #617566; font-size: 11px; line-height: 1.5; margin: 11px 0 18px; }
  .health-metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .health-metric { border: 1px solid #d2e0ce; border-radius: 7px; background: rgba(255,255,255,.32); padding: 10px; }
  .health-metric strong { display: block; font-family: "IBM Plex Mono", monospace; font-size: 12px; color: #456451; }
  .health-metric span { display: block; color: #7b917e; font-size: 9px; margin-top: 4px; }
  .empty-state, .query-error { border: 1px dashed #c4d4cc; border-radius: 10px; background: rgba(251,253,251,.6); min-height: 180px; display: grid; place-items: center; text-align: center; padding: 24px; color: var(--muted); }
  .empty-state svg, .query-error svg { color: #9bb2a8; margin: auto; }
  .empty-state h3, .query-error h3 { color: #52696d; margin: 10px 0 5px; font-size: 14px; }
  .empty-state p, .query-error p { margin: 0 auto 13px; font-size: 11px; max-width: 300px; line-height: 1.5; }
  .skeleton { background: linear-gradient(90deg, #e3ebe7, #f1f5f2, #e3ebe7); background-size: 200% 100%; animation: shimmer 1.3s infinite; border-radius: 7px; }
  .skeleton-card { height: 220px; border: 1px solid var(--line); background: var(--panel); border-radius: 11px; padding: 17px; }
  .skeleton-line { height: 12px; margin-bottom: 11px; }
  .skeleton-line.large { width: 63%; height: 18px; }
  .skeleton-line.short { width: 40%; }
  .modal-backdrop { position: fixed; inset: 0; background: rgba(19, 35, 41, .52); z-index: 50; display: grid; place-items: center; padding: 18px; animation: appear .18s ease-out; }
  .modal { width: min(100%, 580px); max-height: min(760px, calc(100vh - 36px)); overflow: auto; background: #f8fbf8; border: 1px solid #d6e2dc; border-radius: 13px; box-shadow: 0 24px 75px rgba(10, 31, 38, .24); padding: 22px; }
  .modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 15px; margin-bottom: 21px; }
  .modal-title { margin: 5px 0 0; font-size: 20px; letter-spacing: -.045em; font-weight: 800; }
  .close-button { width: 31px; height: 31px; border: 1px solid var(--line); background: transparent; color: var(--muted); border-radius: 7px; display: grid; place-items: center; }
  .close-button:hover { color: var(--ink); background: #edf4ef; }
  .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .form-field.full { grid-column: 1 / -1; }
  .form-label { display: block; color: #557077; font-size: 11px; font-weight: 800; margin-bottom: 6px; }
  .form-input, .form-select { height: 39px; padding: 0 10px; font-size: 12px; }
  .form-help { color: #8b9b99; font-size: 10px; margin-top: 5px; }
  .radio-row { display: flex; gap: 8px; }
  .radio-option { flex: 1; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); padding: 10px; display: flex; gap: 8px; align-items: flex-start; color: #536d73; font-size: 11px; cursor: pointer; }
  .radio-option.selected { border-color: #a7c865; background: #eff7df; color: #547021; }
  .radio-option input { accent-color: #86ae38; margin-top: 1px; }
  .toggle-row { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e3ebe7; padding-top: 15px; margin-top: 4px; }
  .toggle-copy strong { display: block; font-size: 11px; color: #557077; }
  .toggle-copy span { display: block; color: #899b98; font-size: 10px; margin-top: 3px; }
  .toggle { width: 38px; height: 22px; border-radius: 99px; border: 0; background: #c5d2cd; padding: 3px; transition: background .18s; }
  .toggle.on { background: #91b843; }
  .toggle-thumb { display: block; height: 16px; width: 16px; background: #f7fbf7; border-radius: 50%; transition: transform .18s; }
  .toggle.on .toggle-thumb { transform: translateX(16px); }
  .modal-actions { border-top: 1px solid #e3ebe7; margin-top: 22px; padding-top: 15px; display: flex; justify-content: flex-end; gap: 8px; }
  .danger-box { background: #fff0ed; border: 1px solid #e9c6be; color: #8d473c; border-radius: 8px; padding: 12px; font-size: 12px; line-height: 1.5; }
  .danger-box strong { display: block; color: #71352e; margin-bottom: 4px; }
  .danger-button { border: 1px solid #d58f83; background: #c96c5d; color: #fff7f4; height: 38px; border-radius: 8px; padding: 0 14px; display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 800; }
  .danger-button:hover { background: #b95b4d; }
  .toast-note { position: fixed; bottom: 18px; right: 18px; z-index: 70; background: var(--navy); color: #e8f4e8; border: 1px solid #45636a; border-radius: 9px; padding: 12px 15px; box-shadow: var(--shadow); font-size: 12px; max-width: 340px; animation: toast-in .25s ease-out; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes shimmer { to { background-position: -200% 0; } }
  @keyframes appear { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  @media (max-width: 1100px) {
    .metrics-grid { grid-template-columns: repeat(4, 1fr); }
    .metric-card.primary { grid-column: 1 / -1; min-height: 94px; }
    .server-layout, .below-grid { grid-template-columns: 1fr; }
    .command-panel { position: static; }
  }
  @media (max-width: 760px) {
    .sidebar { position: fixed; z-index: 40; left: 0; transform: translateX(-101%); transition: transform .2s; box-shadow: 16px 0 40px rgba(17,42,48,.18); }
    .sidebar.open { transform: translateX(0); }
    .mobile-menu { display: grid; margin-right: 9px; }
    .topbar { padding: 0 17px; }
    .workspace { padding: 23px 17px 40px; }
    .page-intro { align-items: flex-start; flex-direction: column; }
    .metrics-grid { grid-template-columns: 1fr 1fr; }
    .metric-card.primary { grid-column: 1 / -1; }
    .server-grid { grid-template-columns: 1fr; }
    .below-grid { margin-top: 24px; }
    .form-grid { grid-template-columns: 1fr; }
    .form-field.full { grid-column: auto; }
  }
  @media (max-width: 420px) {
    .crumb span { display: none; }
    .top-actions .secondary-button { padding: 0 9px; font-size: 11px; }
    .top-actions .secondary-button span { display: none; }
    .servers-toolbar { align-items: stretch; flex-wrap: wrap; }
    .search-wrap { flex-basis: 100%; }
  }
`;

function formatTime(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(date);
}

function statusLabel(status: Server['status']) {
  const labels: Record<Server['status'], string> = {
    connected: 'Bağlı',
    connecting: 'Bağlanıyor',
    stopped: 'Durduruldu',
    disconnected: 'Koptu',
    error: 'Hata',
  };
  return labels[status];
}

function Dashboard() {
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'attention'>('all');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [modal, setModal] = useState<'create' | 'edit' | 'delete' | null>(null);
  const [editingServer, setEditingServer] = useState<Server | null>(null);
  const [deletingServer, setDeletingServer] = useState<Server | null>(null);
  const [form, setForm] = useState<ServerFormState>(emptyServerForm);
  const [selectedId, setSelectedId] = useState<string>('');
  const [command, setCommand] = useState('');
  const [commandResult, setCommandResult] = useState<{ success: boolean; message: string } | null>(null);

  const serversQuery = useListServers();
  const overviewQuery = useGetOverview();
  const logsQuery = useListLogs();
  const healthQuery = useHealthCheck();
  const createServer = useCreateServer();
  const updateServer = useUpdateServer();
  const deleteServer = useDeleteServer();
  const startServer = useStartServer();
  const stopServer = useStopServer();
  const sendServerCommand = useSendServerCommand();

  const servers = serversQuery.data ?? [];
  const selectedServer = servers.find((server) => server.id === selectedId) ?? servers[0];
  const overview = overviewQuery.data ?? {
    total: servers.length,
    connected: servers.filter((server) => server.status === 'connected').length,
    connecting: servers.filter((server) => server.status === 'connecting').length,
    stopped: servers.filter((server) => server.status === 'stopped').length,
    disconnected: servers.filter((server) => server.status === 'disconnected' || server.status === 'error').length,
  };
  const filteredServers = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('tr-TR');
    return servers.filter((server) => {
      const matchesSearch = !normalizedSearch || `${server.name} ${server.host} ${server.username}`.toLocaleLowerCase('tr-TR').includes(normalizedSearch);
      const matchesFilter = filter === 'all' || ['disconnected', 'error', 'connecting'].includes(server.status);
      return matchesSearch && matchesFilter;
    });
  }, [filter, search, servers]);
  const healthIsReady = healthQuery.data?.status === 'ok' || healthQuery.data?.status === 'healthy';

  function showNotice(next: Notice) {
    setNotice(next);
    window.setTimeout(() => setNotice((current) => current?.text === next.text ? null : current), 4200);
  }

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: getListServersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetOverviewQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListLogsQueryKey() });
  }

  function refreshDashboard() {
    void Promise.all([serversQuery.refetch(), overviewQuery.refetch(), logsQuery.refetch(), healthQuery.refetch()]);
    showNotice({ kind: 'info', text: 'Kontrol merkezi yenileniyor.' });
  }

  function openCreate() {
    setEditingServer(null);
    setForm(emptyServerForm);
    setModal('create');
  }

  function openEdit(server: Server) {
    setEditingServer(server);
    setForm({
      name: server.name,
      host: server.host,
      port: String(server.port),
      username: server.username,
      authType: server.authType,
      version: server.version ?? '',
      authPassword: '',
      autoReconnect: true,
    });
    setModal('edit');
  }

  function closeModal() {
    if (createServer.isPending || updateServer.isPending || deleteServer.isPending) return;
    setModal(null);
    setEditingServer(null);
    setDeletingServer(null);
  }

  function submitServer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.name.trim() || !form.host.trim() || !form.username.trim() || Number(form.port) < 1 || Number(form.port) > 65535) {
      showNotice({ kind: 'error', text: 'Sunucu adı, adres, kullanıcı adı ve geçerli bir port gerekli.' });
      return;
    }
    const payload: ServerInput = {
      name: form.name.trim(),
      host: form.host.trim(),
      port: Number(form.port),
      username: form.username.trim(),
      authType: form.authType,
      ...(form.version.trim() ? { version: form.version.trim() } : {}),
      ...(form.authPassword ? { authPassword: form.authPassword } : {}),
      autoReconnect: form.autoReconnect,
    };
    const callbacks = {
      onSuccess: () => {
        invalidateAll();
        setModal(null);
        showNotice({ kind: 'success', text: editingServer ? 'Sunucu ayarları güncellendi.' : 'Yeni sunucu kontrol merkezine eklendi.' });
      },
      onError: () => showNotice({ kind: 'error', text: editingServer ? 'Sunucu güncellenemedi.' : 'Sunucu eklenemedi.' }),
    };
    if (editingServer) updateServer.mutate({ id: editingServer.id, data: payload }, callbacks);
    else createServer.mutate({ data: payload }, callbacks);
  }

  function confirmDelete() {
    if (!deletingServer) return;
    deleteServer.mutate({ id: deletingServer.id }, {
      onSuccess: () => {
        invalidateAll();
        if (selectedId === deletingServer.id) setSelectedId('');
        setModal(null);
        setDeletingServer(null);
        showNotice({ kind: 'success', text: `${deletingServer.name} kontrol merkezinden kaldırıldı.` });
      },
      onError: () => showNotice({ kind: 'error', text: 'Sunucu kaldırılamadı. Tekrar deneyin.' }),
    });
  }

  function toggleServer(server: Server) {
    const mutation = server.running ? stopServer : startServer;
    mutation.mutate({ id: server.id }, {
      onSuccess: () => {
        invalidateAll();
        showNotice({ kind: 'success', text: server.running ? `${server.name} durduruldu.` : `${server.name} başlatılıyor.` });
      },
      onError: () => showNotice({ kind: 'error', text: `${server.name} için işlem tamamlanamadı.` }),
    });
  }

  function submitCommand(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedServer || !command.trim() || selectedServer.status !== 'connected') return;
    const normalizedCommand = command.trim().startsWith('/') ? command.trim() : `/${command.trim()}`;
    sendServerCommand.mutate({ id: selectedServer.id, data: { command: normalizedCommand } }, {
      onSuccess: (result) => {
        setCommandResult({ success: result.success, message: result.message });
        setCommand('');
        invalidateAll();
      },
      onError: () => setCommandResult({ success: false, message: 'Komut sunucuya iletilemedi.' }),
    });
  }

  function jumpTo(id: string, nav: string) {
    setActiveNav(nav);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setSidebarOpen(false);
  }

  return (
    <>
      <style>{style}</style>
      <div className="ops-app">
        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div className="brand">
            <div className="brand-mark"><Bot size={19} strokeWidth={2.4} /></div>
            <div><div className="brand-name">Velocity</div><span className="brand-sub">bot command center</span></div>
          </div>
          <div className="nav-label">Çalışma alanı</div>
          <nav className="nav" aria-label="Ana navigasyon">
            <button className={`nav-button ${activeNav === 'dashboard' ? 'active' : ''}`} data-testid="nav-dashboard" onClick={() => jumpTo('overview-section', 'dashboard')}><Gauge size={16} /> Genel bakış</button>
            <button className={`nav-button ${activeNav === 'servers' ? 'active' : ''}`} data-testid="nav-servers" onClick={() => jumpTo('servers-section', 'servers')}><ServerIcon size={16} /> Sunucular <span style={{ marginLeft: 'auto', color: '#7f9994', fontSize: 10 }}>{overview.total}</span></button>
            <button className={`nav-button ${activeNav === 'activity' ? 'active' : ''}`} data-testid="nav-activity" onClick={() => jumpTo('activity-section', 'activity')}><Activity size={16} /> Aktivite akışı</button>
          </nav>
          <div className="nav-label" style={{ marginTop: 27 }}>Araçlar</div>
          <nav className="nav">
            <button className="nav-button" data-testid="nav-commands" onClick={() => jumpTo('command-section', 'servers')}><SquareTerminal size={16} /> Komut satırı</button>
            <button className="nav-button" data-testid="nav-settings" onClick={() => showNotice({ kind: 'info', text: 'Ayarlar yakında kontrol merkezine eklenecek.' })}><Settings2 size={16} /> Çalışma ayarları</button>
          </nav>
          <div className="sidebar-spacer" />
          <div className="connection-box" data-testid="health-status">
            <div className="connection-row"><span className={`pulse-dot ${healthQuery.isLoading ? 'skeleton' : ''}`} /> API bağlantısı <span style={{ marginLeft: 'auto', color: 'var(--lime)', fontSize: 10 }}>{healthQuery.isLoading ? '...' : healthIsReady ? 'OK' : 'Kontrol'}</span></div>
            <div className="connection-meta">{healthIsReady ? 'Kontrol merkezi canlı ve yanıt veriyor.' : 'Bağlantı durumu doğrulanıyor.'}</div>
          </div>
          <div className="user-box">
            <div className="avatar">AK</div>
            <div><div className="user-title">Arda Kaya</div><div className="user-meta">Sunucu yöneticisi</div></div>
            <button className="server-menu" data-testid="button-user-menu" onClick={() => showNotice({ kind: 'info', text: 'Profil menüsü yakında.' })}><MoreHorizontal size={16} /></button>
          </div>
        </aside>
        <main className="main">
          <header className="topbar">
            <div className="crumb"><button className="icon-button mobile-menu" data-testid="button-open-menu" onClick={() => setSidebarOpen((open) => !open)}><Menu size={17} /></button><span>Velocity</span><ChevronDown size={13} /><strong>Kontrol merkezi</strong></div>
            <div className="top-actions">
              <button className={`icon-button ${serversQuery.isFetching ? 'refreshing' : ''}`} data-testid="button-refresh-dashboard" onClick={refreshDashboard} title="Yenile"><RefreshCw size={15} /></button>
              <button className="secondary-button" data-testid="button-help" onClick={() => showNotice({ kind: 'info', text: 'İpucu: Bağlı bir sunucunun hızlı komut satırını kullanın.' })}><CircleHelp size={15} /><span>Yardım</span></button>
              <button className="icon-button" data-testid="button-alerts" onClick={() => jumpTo('activity-section', 'activity')}><AlertCircle size={15} /></button>
            </div>
          </header>
          <div className="workspace">
            <section id="overview-section" aria-labelledby="page-title">
              <div className="page-intro">
                <div><div className="eyebrow">Operasyon merkezi / 01</div><h1 className="page-title" id="page-title">Dünyalarınız çevrimiçi.</h1><p className="page-description">Bağlantıları izleyin, botları yönetin ve Minecraft altyapınızı tek bakışta sağlıklı tutun.</p></div>
                <button className="primary-button" data-testid="button-add-server" onClick={openCreate}><Plus size={16} /> Sunucu ekle</button>
              </div>
              {notice && <div className={`notice ${notice.kind}`} data-testid="status-notice"><span>{notice.text}</span><button className="close-button" data-testid="button-dismiss-notice" onClick={() => setNotice(null)}><X size={14} /></button></div>}
              <div className="metrics-grid" data-testid="overview-metrics">
                <MetricCard primary label="Toplam sunucu" value={overviewQuery.isLoading ? '—' : overview.total} note="Yapılandırılmış bağlantı" icon={<Database size={16} />} />
                <MetricCard label="Bağlı" value={overviewQuery.isLoading ? '—' : overview.connected} note="Şu an çevrimiçi" icon={<CheckCircle2 size={16} />} tone="connected" />
                <MetricCard label="Bağlanıyor" value={overviewQuery.isLoading ? '—' : overview.connecting} note="El sıkışma bekliyor" icon={<RotateCcw size={16} />} tone="connecting" />
                <MetricCard label="Durduruldu" value={overviewQuery.isLoading ? '—' : overview.stopped} note="Manuel olarak kapalı" icon={<Pause size={16} />} />
                <MetricCard label="İlgilenilmeli" value={overviewQuery.isLoading ? '—' : overview.disconnected} note="Kopma veya hata" icon={<AlertTriangle size={16} />} tone="error" />
              </div>
            </section>
            <section id="servers-section">
              <div className="section-heading"><div><h2 className="section-title">Sunucu filosu</h2><span className="section-caption">{filteredServers.length} bağlantı gösteriliyor</span></div><button className="secondary-button" data-testid="button-open-add-server" onClick={openCreate}><Plus size={14} /> Ekle</button></div>
              <div className="servers-toolbar">
                <div className="search-wrap"><Search size={15} /><input className="search-input" data-testid="input-search-servers" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Sunucu adı, adres veya kullanıcı ara" /></div>
                <button className={`filter-button ${filter === 'attention' ? 'active' : ''}`} data-testid="button-filter-attention" onClick={() => setFilter((current) => current === 'all' ? 'attention' : 'all')}><Filter size={14} /> {filter === 'attention' ? 'İlgi bekleyen' : 'Filtrele'}</button>
              </div>
              {serversQuery.isLoading ? <div className="server-grid"><SkeletonCard /><SkeletonCard /></div> : serversQuery.isError ? <QueryError onRetry={() => serversQuery.refetch()} /> : filteredServers.length === 0 ? <EmptyServers hasSearch={Boolean(search || filter !== 'all')} onAdd={openCreate} /> : <div className="server-grid">{filteredServers.map((server, index) => <ServerCard key={server.id} server={server} index={index} selected={selectedServer?.id === server.id} onSelect={() => { setSelectedId(server.id); setCommandResult(null); }} onToggle={() => toggleServer(server)} onEdit={() => openEdit(server)} onDelete={() => { setDeletingServer(server); setModal('delete'); }} isMutating={startServer.isPending || stopServer.isPending} />)}</div>}
            </section>
            <section className="server-layout" id="command-section" style={{ marginTop: 31 }}>
              <div />
              <CommandPanel server={selectedServer} command={command} setCommand={setCommand} result={commandResult} onSubmit={submitCommand} onQuickCommand={(value) => setCommand(value)} isPending={sendServerCommand.isPending} />
            </section>
            <section className="below-grid" id="activity-section">
              <ActivityPanel logs={logsQuery.data ?? []} isLoading={logsQuery.isLoading} isError={logsQuery.isError} onRetry={() => logsQuery.refetch()} />
              <HealthPanel status={healthQuery.data?.status} connected={overview.connected} reconnecting={overview.connecting} />
            </section>
          </div>
        </main>
      </div>
      {modal === 'create' || modal === 'edit' ? <ServerModal mode={modal} form={form} setForm={setForm} onClose={closeModal} onSubmit={submitServer} isPending={createServer.isPending || updateServer.isPending} /> : null}
      {modal === 'delete' && deletingServer ? <DeleteModal server={deletingServer} onClose={closeModal} onConfirm={confirmDelete} isPending={deleteServer.isPending} /> : null}
      {notice && notice.kind === 'error' ? <div className="toast-note" data-testid="toast-error">{notice.text}</div> : null}
    </>
  );
}

function MetricCard({ label, value, note, icon, primary = false, tone = '' }: { label: string; value: number | string; note: string; icon: React.ReactNode; primary?: boolean; tone?: string }) {
  return <div className={`metric-card ${primary ? 'primary' : ''}`} data-testid={`metric-${label.toLocaleLowerCase('tr-TR').replaceAll(' ', '-')}`}><div className="metric-label">{label}</div><div className="metric-number" style={tone === 'connected' ? { color: '#648b34' } : tone === 'connecting' ? { color: '#bd812d' } : tone === 'error' ? { color: '#b85c4d' } : undefined}>{value}</div><div className="metric-note">{note}</div><div className="metric-icon">{icon}</div></div>;
}

function SkeletonCard() {
  return <div className="skeleton-card" aria-label="Sunucu yükleniyor"><div className="skeleton skeleton-line short" /><div className="skeleton skeleton-line large" style={{ marginTop: 15 }} /><div className="skeleton skeleton-line" style={{ marginTop: 35 }} /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" style={{ marginTop: 25 }} /></div>;
}

function QueryError({ onRetry }: { onRetry: () => void }) {
  return <div className="query-error"><div><AlertTriangle size={25} /><h3>Veriler alınamadı</h3><p>Kontrol merkezi API'si yanıt vermedi. Bağlantıyı kontrol edip yeniden deneyin.</p><button className="secondary-button" data-testid="button-retry-servers" onClick={onRetry}><RefreshCw size={14} /> Yeniden dene</button></div></div>;
}

function EmptyServers({ hasSearch, onAdd }: { hasSearch: boolean; onAdd: () => void }) {
  return <div className="empty-state"><div>{hasSearch ? <Search size={25} /> : <ServerIcon size={25} />}<h3>{hasSearch ? 'Eşleşen sunucu yok' : 'Henüz bir sunucu yok'}</h3><p>{hasSearch ? 'Arama veya filtreyi değiştirerek tekrar deneyin.' : 'İlk Minecraft bağlantınızı ekleyin; dünyanın durumunu buradan izleyin.'}</p>{!hasSearch && <button className="primary-button" data-testid="button-empty-add-server" onClick={onAdd}><Plus size={15} /> İlk sunucuyu ekle</button>}</div></div>;
}

function ServerCard({ server, index, selected, onSelect, onToggle, onEdit, onDelete, isMutating }: { server: Server; index: number; selected: boolean; onSelect: () => void; onToggle: () => void; onEdit: () => void; onDelete: () => void; isMutating: boolean }) {
  const isBusy = isMutating && (server.running || !server.running);
  return <article className="server-card" data-testid={`card-server-${server.id}`} style={{ animationDelay: `${index * 50}ms`, borderColor: selected ? '#a9c76b' : undefined }}>
    <div className="server-top"><div className="server-identity"><div className="server-glyph"><Gamepad2 size={17} /></div><div style={{ minWidth: 0 }}><h3 className="server-name">{server.name}</h3><div className="server-address">{server.host}:{server.port}</div></div></div><div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}><span className={`status-pill status-${server.status}`} data-testid={`status-server-${server.id}`}><span className="status-dot" />{statusLabel(server.status)}</span><button className="server-menu" data-testid={`button-menu-server-${server.id}`} onClick={onEdit} title="Sunucuyu düzenle"><MoreHorizontal size={17} /></button></div></div>
    <div className="server-details"><div><div className="detail-label">Kullanıcı</div><div className="detail-value">{server.username}</div></div><div><div className="detail-label">Sürüm</div><div className="detail-value">{server.version || 'Otomatik'}</div></div><div><div className="detail-label">Son bağlantı</div><div className="detail-value">{formatTime(server.connectedAt)}</div></div><div><div className="detail-label">Yeniden deneme</div><div className="detail-value">{server.reconnectAttempts} kez</div></div></div>
    {server.lastError && <div className="server-error"><AlertCircle size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />{server.lastError}</div>}
    <div className="card-actions"><button className={`card-action ${server.running ? 'stop' : 'start'}`} data-testid={`${server.running ? 'button-stop' : 'button-start'}-server-${server.id}`} onClick={onToggle} disabled={isBusy}>{isBusy ? <Loader2 size={13} className="refreshing" /> : server.running ? <SquareTerminal size={13} /> : <Play size={13} />}{isBusy ? 'İşleniyor' : server.running ? 'Durdur' : 'Başlat'}</button><button className="card-action" data-testid={`button-command-server-${server.id}`} onClick={onSelect}><Command size={13} /> Komut satırı</button><button className="card-action" data-testid={`button-delete-server-${server.id}`} onClick={onDelete} aria-label={`${server.name} sunucusunu sil`}><Trash2 size={13} /></button></div>
  </article>;
}

function CommandPanel({ server, command, setCommand, result, onSubmit, onQuickCommand, isPending }: { server?: Server; command: string; setCommand: (value: string) => void; result: { success: boolean; message: string } | null; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void; onQuickCommand: (value: string) => void; isPending: boolean }) {
  const quickCommands = ['list', 'tps', 'save-all', 'time set day'];
  return <div className="command-panel"><div className="command-header"><div><div className="command-kicker">Hızlı müdahale</div><h2 className="command-title">Komut satırı</h2><div className="command-server"><span className="pulse-dot" style={{ background: server?.status === 'connected' ? 'var(--lime)' : '#81979a' }} />{server ? `${server.name} · ${server.host}` : 'Bir sunucu seçin'}</div></div><select className="command-select" data-testid="select-command-server" value={server?.id ?? ''} disabled aria-label="Komut sunucusu"><option value={server?.id ?? ''}>{server?.name ?? 'Sunucu yok'}</option></select></div><form className="command-form" onSubmit={onSubmit}><div className="command-input-wrap"><span className="command-prompt">/</span><input className="command-input" data-testid="input-server-command" value={command} onChange={(event) => setCommand(event.target.value)} placeholder={server ? 'Komut yazın...' : 'Önce sunucu seçin'} disabled={!server || server.status !== 'connected' || isPending} /><button className="send-button" data-testid="button-send-command" type="submit" disabled={!server || server.status !== 'connected' || !command.trim() || isPending} aria-label="Komutu gönder">{isPending ? <Loader2 size={14} className="refreshing" /> : <Send size={14} />}</button></div><div className="command-hint">{server?.status === 'connected' ? 'Enter ile gönder · Komut başındaki / otomatik temizlenir' : 'Komut göndermek için bağlı bir sunucu gerekli'}</div>{result && <div className={`command-result ${result.success ? 'success' : 'error'}`} data-testid="command-result"><strong>{result.success ? 'Komut uygulandı' : 'Komut başarısız'}</strong><br />{result.message}</div>}</form><div className="quick-commands">{quickCommands.map((item) => <button className="quick-command" key={item} data-testid={`button-quick-command-${item.replaceAll(' ', '-')}`} onClick={() => onQuickCommand(item)} disabled={!server || server.status !== 'connected'}>/{item}</button>)}</div></div>;
}

function ActivityPanel({ logs, isLoading, isError, onRetry }: { logs: Array<{ id: string; message: string; level: 'info' | 'success' | 'warning' | 'error'; createdAt: string }>; isLoading: boolean; isError: boolean; onRetry: () => void }) {
  return <div className="activity-card"><div className="section-heading"><div><h2 className="section-title">Son aktivite</h2><span className="section-caption">Tüm bağlantılardan gelen olaylar</span></div><Activity size={17} color="#7d9892" /></div>{isLoading ? <div className="activity-list"><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" /></div> : isError ? <QueryError onRetry={onRetry} /> : logs.length === 0 ? <div className="empty-state" style={{ minHeight: 145, marginTop: 12 }}><div><Clock3 size={23} /><h3>Aktivite bekleniyor</h3><p>Sunucularınız hareket ettikçe olaylar burada görünecek.</p></div></div> : <div className="activity-list">{logs.slice(0, 6).map((log) => <div className="activity-row" key={log.id} data-testid={`activity-log-${log.id}`}><div className={`activity-marker marker-${log.level}`}>{log.level === 'success' ? <Check size={14} /> : log.level === 'error' ? <AlertCircle size={14} /> : log.level === 'warning' ? <AlertTriangle size={14} /> : <Zap size={14} />}</div><div><div className="activity-message">{log.message}</div><div className="activity-time">{formatTime(log.createdAt)}</div></div></div>)}</div>}</div>;
}

function HealthPanel({ status, connected, reconnecting }: { status?: string; connected: number; reconnecting: number }) {
  return <div className="health-card" data-testid="panel-system-health"><div className="health-title-row"><h2 className="health-title">Sistem durumu</h2><span className="health-status"><span className="status-dot" style={{ display: 'inline-block', marginRight: 5 }} />{status === 'ok' || status === 'healthy' ? 'Çalışıyor' : 'İzleniyor'}</span></div><p className="health-copy">Velocity API ve bağlantı yöneticisi, sunucularınız için düzenli sağlık sinyali topluyor.</p><div className="health-metrics"><div className="health-metric"><strong>{connected}</strong><span>AKTİF BOT</span></div><div className="health-metric"><strong>{reconnecting}</strong><span>BAĞLANIYOR</span></div></div></div>;
}

function ServerModal({ mode, form, setForm, onClose, onSubmit, isPending }: { mode: 'create' | 'edit'; form: ServerFormState; setForm: (value: ServerFormState) => void; onClose: () => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void; isPending: boolean }) {
  const patch = (value: Partial<ServerFormState>) => setForm({ ...form, ...value });
  return <div className="modal-backdrop" role="presentation"><div className="modal" role="dialog" aria-modal="true" aria-labelledby="server-modal-title"><div className="modal-header"><div><div className="eyebrow">{mode === 'create' ? 'Yeni bağlantı / 01' : 'Bağlantı ayarları / 01'}</div><h2 className="modal-title" id="server-modal-title">{mode === 'create' ? 'Sunucu ekle' : 'Sunucuyu düzenle'}</h2></div><button className="close-button" data-testid="button-close-server-modal" onClick={onClose} aria-label="Kapat"><X size={16} /></button></div><form onSubmit={onSubmit}><div className="form-grid"><div className="form-field full"><label className="form-label" htmlFor="server-name">Sunucu adı</label><input className="form-input" id="server-name" data-testid="input-server-name" value={form.name} onChange={(event) => patch({ name: event.target.value })} placeholder="Örn. Kızıl Orman" /></div><div className="form-field"><label className="form-label" htmlFor="server-host">Sunucu adresi</label><input className="form-input" id="server-host" data-testid="input-server-host" value={form.host} onChange={(event) => patch({ host: event.target.value })} placeholder="play.ornek.net" /></div><div className="form-field"><label className="form-label" htmlFor="server-port">Port</label><input className="form-input" id="server-port" data-testid="input-server-port" type="number" min="1" max="65535" value={form.port} onChange={(event) => patch({ port: event.target.value })} /></div><div className="form-field"><label className="form-label" htmlFor="server-username">Bot kullanıcı adı</label><input className="form-input" id="server-username" data-testid="input-server-username" value={form.username} onChange={(event) => patch({ username: event.target.value })} placeholder="VelocityBot" /></div><div className="form-field"><label className="form-label" htmlFor="server-version">Minecraft sürümü <span style={{ color: '#9aaa9e', fontWeight: 400 }}>isteğe bağlı</span></label><input className="form-input" id="server-version" data-testid="input-server-version" value={form.version} onChange={(event) => patch({ version: event.target.value })} placeholder="1.21.4" /></div><div className="form-field full"><div className="form-label">Kimlik doğrulama</div><div className="radio-row"><label className={`radio-option ${form.authType === 'offline' ? 'selected' : ''}`}><input type="radio" name="authType" data-testid="radio-auth-offline" checked={form.authType === 'offline'} onChange={() => patch({ authType: 'offline' })} /> <span><strong>Offline</strong><br /><small>Yerel kullanıcı adı</small></span></label><label className={`radio-option ${form.authType === 'microsoft' ? 'selected' : ''}`}><input type="radio" name="authType" data-testid="radio-auth-microsoft" checked={form.authType === 'microsoft'} onChange={() => patch({ authType: 'microsoft' })} /> <span><strong>Microsoft</strong><br /><small>Hesap ile doğrula</small></span></label></div></div><div className="form-field full"><label className="form-label" htmlFor="server-password">Kimlik parolası <span style={{ color: '#9aaa9e', fontWeight: 400 }}>isteğe bağlı</span></label><input className="form-input" id="server-password" data-testid="input-server-auth-password" type="password" value={form.authPassword} onChange={(event) => patch({ authPassword: event.target.value })} placeholder={mode === 'edit' ? 'Değiştirmemek için boş bırakın' : 'Parola'} /><div className="form-help">Parola yalnızca güvenli bağlantı için kullanılır ve arayüzde gösterilmez.</div></div><div className="form-field full"><div className="toggle-row"><div className="toggle-copy"><strong>Otomatik yeniden bağlan</strong><span>Bağlantı koptuğunda botu tekrar denesin.</span></div><button type="button" className={`toggle ${form.autoReconnect ? 'on' : ''}`} data-testid="button-toggle-auto-reconnect" onClick={() => patch({ autoReconnect: !form.autoReconnect })} aria-pressed={form.autoReconnect}><span className="toggle-thumb" /></button></div></div></div><div className="modal-actions"><button type="button" className="secondary-button" data-testid="button-cancel-server-form" onClick={onClose}>Vazgeç</button><button type="submit" className="primary-button" data-testid="button-submit-server-form" disabled={isPending}>{isPending ? <Loader2 size={15} className="refreshing" /> : <Check size={15} />}{isPending ? 'Kaydediliyor' : mode === 'create' ? 'Sunucuyu ekle' : 'Değişiklikleri kaydet'}</button></div></form></div></div>;
}

function DeleteModal({ server, onClose, onConfirm, isPending }: { server: Server; onClose: () => void; onConfirm: () => void; isPending: boolean }) {
  return <div className="modal-backdrop" role="presentation"><div className="modal" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title"><div className="modal-header"><div><div className="eyebrow">Kalıcı işlem / 02</div><h2 className="modal-title" id="delete-modal-title">Sunucuyu kaldır?</h2></div><button className="close-button" data-testid="button-close-delete-modal" onClick={onClose}><X size={16} /></button></div><div className="danger-box"><strong>{server.name} bağlantısı kaldırılacak.</strong>Bu işlem bot yapılandırmasını kontrol merkezinden siler. Minecraft dünyanız veya sunucu dosyalarınız etkilenmez.</div><div className="modal-actions"><button className="secondary-button" data-testid="button-cancel-delete-server" onClick={onClose}>Vazgeç</button><button className="danger-button" data-testid="button-confirm-delete-server" onClick={onConfirm} disabled={isPending}>{isPending ? <Loader2 size={14} className="refreshing" /> : <Trash2 size={14} />}{isPending ? 'Kaldırılıyor' : 'Bağlantıyı kaldır'}</button></div></div></div>;
}

function Router() {
  return <Switch><Route path="/" component={Dashboard} /><Route component={() => <Dashboard />} /></Switch>;
}

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><ErrorBoundary resetKey="/"><Router /></ErrorBoundary></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

export default App;
