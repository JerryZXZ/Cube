import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { createApp } from './app';
import { renderEdit } from './ui/edit';
import { renderHome } from './ui/home';
import { renderScan } from './ui/scan';
import { renderSelftest } from './ui/selftest';
import { renderSolve } from './ui/solve';

const app = createApp(document.querySelector<HTMLElement>('#app')!, {
  home: renderHome,
  scan: renderScan,
  edit: renderEdit,
  solve: renderSolve,
  selftest: renderSelftest,
});
app.go('home');

registerSW({ immediate: true });
