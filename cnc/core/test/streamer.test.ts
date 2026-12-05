import { beforeEach, describe, expect, it } from 'vitest';
import { GrblHub, cleanGcode, cleanGcodeLine } from '../src/index';
import type { HubMsg, JobInfo } from '../src/index';

const BANNER = "\r\nGrbl 1.1h ['$' for help]\r\n";
let t = 0;
let writes: string[] = [];
let msgs: HubMsg[] = [];
let hub: GrblHub;
const dec = new TextDecoder();

const lines = () => writes.filter((w) => w.endsWith('\n')).map((w) => w.slice(0, -1));
const jobs = (): JobInfo[] => msgs.flatMap((m) => (m.t === 'job' ? [m.job] : []));
const lastJob = () => jobs().at(-1);
const has = (m: HubMsg) => msgs.some((x) => JSON.stringify(x) === JSON.stringify(m));
const ready = () => {
  hub.connected('COM3');
  hub.rx(BANNER);
};

beforeEach(() => {
  t = 1000;
  writes = [];
  msgs = [];
  hub = new GrblHub({ write: (b) => writes.push(dec.decode(b)), emit: (m) => msgs.push(m), now: () => t });
});

describe('cleanGcode', () => {
  it('strips comments but keeps MSG', () => {
    const g = '%\n; header\nG21 ; mm\n\n  (setup) G90 (abs)\nG0 X1 Y2\r\n(MSG, change tool)\nM0\n(unclosed\n%\n';
    expect(cleanGcode(g)).toEqual(['G21', 'G90', 'G0 X1 Y2', '(MSG, change tool)', 'M0']);
    expect(cleanGcodeLine('  %  ')).toBeNull();
  });
});

describe('GrblHub', () => {
  it('holds lines until the banner', () => {
    hub.connected('COM3');
    expect(msgs[0]).toEqual({ t: 'conn', connected: true, port: 'COM3' });
    hub.handle({ t: 'send', lines: ['$X'] });
    expect(lines()).toEqual([]);
    hub.rx(BANNER);
    expect(lines()).toEqual(['$X']);
  });

  it('releases lines after the boot grace', () => {
    hub.connected('COM3');
    hub.handle({ t: 'send', lines: ['$X'] });
    t += 2600;
    hub.tick();
    expect(lines()).toEqual(['$X']);
    expect(writes[0]).toBe('?');
  });

  it('sends one line at a time and echoes tx + ok', () => {
    ready();
    hub.handle({ t: 'send', lines: [' G0 X1 ', '', 'G0 X2'] });
    expect(lines()).toEqual(['G0 X1']);
    hub.rx('ok\r\n');
    expect(lines()).toEqual(['G0 X1', 'G0 X2']);
    hub.rx('ok\n');
    const console = msgs.filter((m) => m.t === 'line');
    expect(console).toEqual([
      { t: 'line', dir: 'rx', text: "Grbl 1.1h ['$' for help]" },
      { t: 'line', dir: 'tx', text: 'G0 X1' },
      { t: 'line', dir: 'rx', text: 'ok' },
      { t: 'line', dir: 'tx', text: 'G0 X2' },
      { t: 'line', dir: 'rx', text: 'ok' },
    ]);
  });

  it('handles chunked rx', () => {
    ready();
    hub.handle({ t: 'send', lines: ['A', 'B'] });
    hub.rx('o');
    expect(lines()).toEqual(['A']);
    hub.rx('k\r');
    hub.rx('\n<Idle|MPos:0,0,0>\r\ner');
    hub.rx('ror:9\r\n');
    expect(lines()).toEqual(['A', 'B']);
    expect(has({ t: 'status', raw: '<Idle|MPos:0,0,0>' })).toBe(true);
    expect(has({ t: 'line', dir: 'rx', text: 'error:9' })).toBe(true);
  });

  it('streams a job with throttled progress', () => {
    ready();
    hub.handle({ t: 'job.start', name: 'a', gcode: 'G21 ; mm\n\nG0 X1\nG0 X2\n' });
    expect(lastJob()).toMatchObject({ state: 'running', name: 'a', acked: 0, total: 3 });
    expect(lines()).toEqual(['G21']);
    hub.rx('ok\n');
    hub.rx('ok\n');
    expect(jobs()).toHaveLength(1);
    hub.tick();
    expect(lastJob()).toMatchObject({ state: 'running', acked: 2 });
    hub.rx('ok\n');
    expect(lastJob()).toMatchObject({ state: 'done', name: 'a', acked: 3, total: 3 });
    expect(lines()).toEqual(['G21', 'G0 X1', 'G0 X2']);
    expect(msgs.some((m) => m.t === 'line' && (m.dir === 'tx' || m.text === 'ok'))).toBe(false);
    hub.tick();
    expect(jobs()).toHaveLength(3);
  });

  it('echoes the resume offset of a job and keeps it to the end', () => {
    ready();
    hub.handle({ t: 'job.start', name: 'r', gcode: 'G21\nG0 X1\nG0 X2', startLine: 40, preamble: 1 });
    expect(lastJob()).toMatchObject({ state: 'running', name: 'r', acked: 0, total: 3, startLine: 40, preamble: 1 });
    hub.rx('ok\nok\nok\n');
    expect(lastJob()).toMatchObject({ state: 'done', name: 'r', acked: 3, total: 3, startLine: 40, preamble: 1 });
    hub.handle({ t: 'job.start', name: 's', gcode: 'G0', startLine: -1 });
    expect(lastJob()).toMatchObject({ state: 'running', name: 's', acked: 0, total: 1 });
  });

  it('ends the job on error:N', () => {
    ready();
    hub.handle({ t: 'job.start', name: 'b', gcode: 'G0\nBAD\nG1' });
    hub.rx('ok\nerror:20\n');
    expect(lastJob()).toMatchObject({ state: 'error', acked: 1, error: 'error:20 at line 2: BAD' });
    expect(lines()).toEqual(['G0', 'BAD']);
    expect(has({ t: 'line', dir: 'rx', text: 'error:20' })).toBe(true);
  });

  it('pauses streaming on hold and resumes', () => {
    ready();
    hub.handle({ t: 'job.start', name: 'c', gcode: 'G1 X1\nG1 X2\nG1 X3' });
    hub.handle({ t: 'realtime', cmd: 'hold' });
    expect(writes.at(-1)).toBe('!');
    expect(lastJob()?.state).toBe('paused');
    hub.rx('ok\n');
    expect(lines()).toEqual(['G1 X1']);
    hub.handle({ t: 'send', lines: ['G0'] });
    expect(msgs.at(-1)).toEqual({ t: 'line', dir: 'rx', text: 'error: job running' });
    hub.handle({ t: 'realtime', cmd: 'resume' });
    expect(writes.at(-2)).toBe('~');
    expect(lastJob()?.state).toBe('running');
    expect(lines()).toEqual(['G1 X1', 'G1 X2']);
  });

  it('stop writes reset, clears the queue and ignores the following banner', () => {
    ready();
    hub.handle({ t: 'job.start', name: 'd', gcode: 'G1 X1\nG1 X2\nG1 X3' });
    hub.handle({ t: 'job.stop' });
    expect(writes.at(-1)).toBe('\x18');
    expect(lastJob()).toMatchObject({ state: 'stopped', acked: 0 });
    hub.rx(BANNER);
    hub.tick();
    expect(lastJob()?.state).toBe('stopped');
    expect(lines()).toEqual(['G1 X1']);
    hub.handle({ t: 'send', lines: ['$X'] });
    expect(lines()).toEqual(['G1 X1', '$X']);
  });

  it('realtime reset stops the job', () => {
    ready();
    hub.handle({ t: 'job.start', name: 'r', gcode: 'G1 X1\nG1 X2' });
    hub.handle({ t: 'realtime', cmd: 'reset' });
    expect(writes.at(-1)).toBe('\x18');
    expect(lastJob()?.state).toBe('stopped');
  });

  it('ALARM and unexpected banners end the job in error', () => {
    ready();
    hub.handle({ t: 'job.start', name: 'e', gcode: 'G1 X1\nG1 X2' });
    hub.rx('ALARM:1\r\n');
    expect(lastJob()).toMatchObject({ state: 'error', error: 'ALARM:1' });
    hub.handle({ t: 'job.start', name: 'f', gcode: 'G1 X1\nG1 X2' });
    hub.rx(BANNER);
    expect(lastJob()).toMatchObject({ name: 'f', state: 'error', error: 'GRBL reset' });
  });

  it('rejects when not connected or job running', () => {
    hub.handle({ t: 'send', lines: ['$X'] });
    expect(msgs.at(-1)).toEqual({ t: 'line', dir: 'rx', text: 'error: not connected' });
    hub.handle({ t: 'job.start', name: 'x', gcode: 'G0' });
    expect(msgs.at(-1)).toEqual({ t: 'line', dir: 'rx', text: 'error: not connected' });
    ready();
    hub.handle({ t: 'job.start', name: 'x', gcode: 'G0\nG1' });
    hub.handle({ t: 'job.start', name: 'y', gcode: 'G0' });
    expect(msgs.at(-1)).toEqual({ t: 'line', dir: 'rx', text: 'error: job running' });
    expect(writes).toEqual(['G0\n']);
  });

  it('throttles status to 10/s and keeps the last one', () => {
    ready();
    hub.rx('<Idle|A>\n<Idle|B>\n');
    t += 50;
    hub.rx('<Idle|C>\n');
    t += 60;
    hub.rx('<Idle|D>\n');
    expect(msgs.filter((m) => m.t === 'status')).toEqual([{ t: 'status', raw: '<Idle|A>' }, { t: 'status', raw: '<Idle|D>' }]);
    hub.rx('<Run|E>\n');
    expect(hub.snapshot()).toMatchObject({ connected: true, port: 'COM3', lastStatus: '<Run|E>', rev: 0 });
  });

  it('never drops a status carrying WCO', () => {
    ready();
    hub.rx('<Idle|MPos:1,2,3>\n<Idle|MPos:1,2,3|WCO:1,2,0>\n');
    expect(msgs.filter((m) => m.t === 'status').map((m) => (m as { raw: string }).raw)).toEqual(['<Idle|MPos:1,2,3>', '<Idle|MPos:1,2,3|WCO:1,2,0>']);
  });

  it('disconnect ends a running job in error', () => {
    ready();
    hub.handle({ t: 'job.start', name: 'g', gcode: 'G0\nG1' });
    hub.disconnected('câble');
    expect(msgs.at(-2)).toEqual({ t: 'conn', connected: false, port: 'COM3', error: 'câble' });
    expect(lastJob()).toMatchObject({ state: 'error', error: 'câble' });
    expect(hub.snapshot().connected).toBe(false);
    hub.tick();
    expect(writes).toEqual(['G0\n']);
  });

  it('ignores adapter-level messages', () => {
    hub.handle({ t: 'ports' });
    hub.handle({ t: 'connect', port: 'x', baud: 115200 });
    hub.handle({ t: 'disconnect' });
    expect(msgs).toEqual([]);
  });

  it('reports the start and end of a finished job', () => {
    ready();
    t = 5000;
    hub.handle({ t: 'job.start', name: 'a', gcode: 'G0 X1\nG0 X2' });
    expect(lastJob()).toMatchObject({ state: 'running', startedAt: 5000 });
    expect(lastJob()?.endedAt).toBeUndefined();
    t = 9000;
    hub.rx('ok\r\n');
    t = 12000;
    hub.rx('ok\r\n');
    expect(lastJob()).toMatchObject({ state: 'done', startedAt: 5000, endedAt: 12000 });
  });

  it('reports the end of a stopped job, and a new job starts over', () => {
    ready();
    t = 5000;
    hub.handle({ t: 'job.start', name: 'a', gcode: 'G0 X1\nG0 X2' });
    t = 7000;
    hub.handle({ t: 'job.stop' });
    expect(lastJob()).toMatchObject({ state: 'stopped', startedAt: 5000, endedAt: 7000 });
    t = 20000;
    hub.handle({ t: 'job.start', name: 'b', gcode: 'G0 X3' });
    expect(lastJob()).toMatchObject({ state: 'running', startedAt: 20000 });
    expect(lastJob()?.endedAt).toBeUndefined();
  });
});
