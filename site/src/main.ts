import './styles.css';
import { createTerminal } from './demo/xterm';

const term = await createTerminal(document.getElementById('term')!, { cols: 80, rows: 24 });
term.write('tasmiyah demo — coming together\r\n');
