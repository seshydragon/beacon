import { useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleHelp,
  Play,
  Printer,
  RotateCcw,
  ShieldCheck,
  Siren,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import type { RouteName } from '../lib/types';
import { useStore } from '../lib/store';
import { DRILL } from '../lib/data';
import { htmlEscape, printHtmlDocument } from '../lib/print';
import { Button, PageHead, Pill } from '../components/ui';

type Answer = { index: number; selected: number; correct: boolean };

export function Drill({ navigate }: { navigate: (route: RouteName) => void }) {
  const { app, addLog, pushToast } = useStore();
  const [stage, setStage] = useState<'intro' | 'quiz' | 'result'>('intro');
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const logged = useRef(false);

  const question = DRILL[index];
  const score = answers.filter((answer) => answer.correct).length;
  const correctIndex = question.options.findIndex((option) => option.correct);

  function start() {
    setStage('quiz');
    setIndex(0);
    setSelected(null);
    setAnswers([]);
    logged.current = false;
    window.scrollTo(0, 0);
  }

  function choose(optionIndex: number) {
    if (selected !== null) return;
    setSelected(optionIndex);
    setAnswers((prev) => [
      ...prev.filter((answer) => answer.index !== index),
      { index, selected: optionIndex, correct: question.options[optionIndex].correct },
    ]);
  }

  function next() {
    if (selected === null) return;
    if (index + 1 < DRILL.length) {
      setIndex(index + 1);
      setSelected(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setStage('result');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!logged.current) {
      logged.current = true;
      const completedScore = answers.filter((answer) => answer.correct).length;
      addLog(
        'readiness',
        `No-EHR ransomware drill completed: ${completedScore}/${DRILL.length} correct.`,
      );
      pushToast('Drill complete. Review the misses with your team.', 'ok');
    }
  }

  const finalScore = answers.filter((answer) => answer.correct).length;
  const grade =
    finalScore === DRILL.length
      ? { label: 'Response-ready', tone: 'safe' as const, copy: 'Every decision landed. Now run it with the front desk and nursing, not just leadership.' }
      : finalScore >= 6
        ? { label: 'Strong, with gaps', tone: 'info' as const, copy: 'The core instincts are right. Rehearse the misses with the people who would be on shift.' }
        : finalScore >= 4
          ? { label: 'Needs rehearsal', tone: 'warn' as const, copy: 'Several choices would cost time or create a second privacy breach. Schedule a no-EHR hour this month.' }
          : { label: 'Rehearse now', tone: 'danger' as const, copy: 'These are the decisions that decide whether a bad day becomes a catastrophe. Start with containment and backups.' };

  function printRecord() {
    try {
      const rows = DRILL.map((item, itemIndex) => {
        const answer = answers.find((entry) => entry.index === itemIndex);
        return `<tr><td>${itemIndex + 1}</td><td>${item.prompt}<br><span class="caption">${item.scenario}</span></td><td>${answer ? (answer.correct ? 'Correct' : 'Incorrect') : '—'}</td><td>${item.teach}</td></tr>`;
      }).join('');
      printHtmlDocument(
        'Ransomware drill record',
        `<h1>${htmlEscape(app.entity.name)} — no-EHR drill record</h1>
        <p class="sub">${new Date().toLocaleDateString('en-US', { dateStyle: 'long' })} · score ${finalScore}/${DRILL.length} · grade ${grade.label}</p>
        <div class="banner">${grade.copy}</div>
        <table><tr><th style="width:5%">#</th><th>Decision</th><th style="width:12%">Result</th><th style="width:32%">Teaching point</th></tr>${rows}</table>
        <p class="note">Completed on Beacon. This is a training record, not evidence of compliance. Repeat with every shift and after any staffing change.</p>
        <div class="sig"><div>Facilitator</div><div>Date</div></div>`,
      );
    } catch {
      pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  if (stage === 'intro') {
    return (
      <div className="drill-shell">
        <PageHead
        icon={<Play size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Training · no patient data"
          title="Eight decisions. Three minutes. No EHR."
          sub="A ransomware drill for the people who will actually be at the front desk, in the exam room and on the phone — not a policy quiz."
          actions={
            <Button variant="ghost" onClick={() => navigate('command')}>
              Exit
            </Button>
          }
        />
        <section className="drill-card">
          <div className="drill-scenario">
            <Siren size={11} /> 08:12 · Tuesday
          </div>
          <h2 className="drill-q">
            A receptionist’s screen is locked with a countdown. The EHR is frozen. A patient with chest
            pain is walking in. What does your team do next?
          </h2>
          <p className="lead" style={{ maxWidth: '64ch' }}>
            This drill scores the decisions that protect patients, evidence and the law — the ones that
            are hard to remember while everyone is shouting.
          </p>
          <div className="grid-3" style={{ marginTop: 26 }}>
            {[
              { icon: CircleHelp, label: '8 decisions', text: 'Multiple choice, immediate teaching point after every answer.' },
              { icon: Timer, label: '~3 minutes', text: 'Short enough to run at a staff huddle, long enough to expose gaps.' },
              { icon: ShieldCheck, label: 'No PHI', text: 'Nothing is scored or sent anywhere. The result stays local.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="card pad-sm" style={{ background: 'rgba(255,255,255,.02)' }}>
                  <Icon size={17} style={{ color: 'var(--sky)' }} />
                  <div style={{ fontWeight: 560, fontSize: 13, marginTop: 8 }}>{item.label}</div>
                  <p className="tiny muted" style={{ marginTop: 3, lineHeight: 1.55 }}>{item.text}</p>
                </div>
              );
            })}
          </div>
          <div className="banner info" style={{ marginTop: 22 }}>
            <ShieldCheck size={15} />
            <div>
              <span className="banner-title">Run it out loud.</span>
              The score is for the team, not the individual. Pause after each question and ask what
              would actually happen in this building.
            </div>
          </div>
          <div className="hero-actions" style={{ marginTop: 22 }}>
            <Button variant="primary" size="lg" icon={Play} onClick={start}>
              Start the drill
            </Button>
            <Button variant="ghost" size="lg" icon={ArrowRight} onClick={() => navigate('readiness')}>
              Readiness assessment
            </Button>
          </div>
        </section>
      </div>
    );
  }

  if (stage === 'result') {
    return (
      <div className="drill-shell">
        <PageHead
        icon={<Play size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Drill complete"
          title="How did the team do?"
          sub="The number matters less than the conversation. Review every miss and name who owns the fix."
          actions={
            <Button variant="ghost" onClick={() => navigate('command')}>
              Exit
            </Button>
          }
        />
        <section className="drill-card">
          <div className="score-hero">
            <div className="score-big">
              {finalScore}
              <small> / {DRILL.length}</small>
            </div>
            <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
              <Pill tone={grade.tone} dot lg>{grade.label}</Pill>
            </div>
            <p className="lead" style={{ maxWidth: '52ch', margin: '16px auto 0' }}>{grade.copy}</p>
          </div>

          <div className="divider" style={{ margin: '26px 0' }} />

          <div className="eyebrow" style={{ marginBottom: 12 }}>Decision review</div>
          <div className="stack-sm">
            {DRILL.map((item, itemIndex) => {
              const answer = answers.find((entry) => entry.index === itemIndex);
              return (
                <div
                  key={item.id}
                  className="mini-row"
                  style={{ alignItems: 'flex-start', padding: '11px 12px' }}
                >
                  {answer?.correct ? (
                    <CheckCircle2 size={14} style={{ color: 'var(--mint)', flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <XCircle size={14} style={{ color: 'var(--signal)', flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div>
                    <div style={{ color: 'var(--ink-2)', fontSize: 12 }}>{item.prompt}</div>
                    <div className="tiny dim" style={{ marginTop: 3 }}>
                      {answer?.correct ? 'Correct. ' : 'Review: '}
                      {item.teach}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hero-actions" style={{ marginTop: 24 }}>
            <Button variant="primary" icon={RotateCcw} onClick={start}>
              Run it again
            </Button>
            <Button variant="secondary" icon={ShieldCheck} onClick={() => navigate('readiness')}>
              Open readiness
            </Button>
            <Button variant="ghost" icon={Printer} onClick={printRecord}>
              Print record
            </Button>
          </div>
          <p className="tiny dim" style={{ marginTop: 16, lineHeight: 1.6 }}>
            The score is stored only in this device’s local audit log. It is a training record, not
            evidence of compliance.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="drill-shell">
      <div className="row-between" style={{ marginBottom: 18 }}>
        <div className="drill-progress" style={{ flex: 1, marginBottom: 0 }}>
          {DRILL.map((_, itemIndex) => (
            <i
              key={itemIndex}
              className={itemIndex < index ? 'done' : itemIndex === index ? 'current' : ''}
            />
          ))}
        </div>
        <span className="mono tiny dim" style={{ marginLeft: 16, whiteSpace: 'nowrap' }}>
          DECISION {index + 1} / {DRILL.length}
        </span>
      </div>

      <section className="drill-card">
        <div className="drill-scenario">
          <Siren size={11} /> {question.scenario}
        </div>
        <h2 className="drill-q">{question.prompt}</h2>

        <div className="drill-options">
          {question.options.map((option, optionIndex) => {
            let className = 'drill-option';
            if (selected !== null) {
              if (option.correct) className += ' correct';
              else if (optionIndex === selected) className += ' wrong';
              else className += ' dim';
            }
            return (
              <button
                key={option.text}
                type="button"
                className={className}
                disabled={selected !== null}
                onClick={() => choose(optionIndex)}
              >
                <span className="opt-letter">{String.fromCharCode(65 + optionIndex)}</span>
                <span>{option.text}</span>
                {selected !== null && option.correct && (
                  <Check size={15} style={{ marginLeft: 'auto', color: 'var(--mint)', flexShrink: 0 }} />
                )}
                {selected !== null && optionIndex === selected && !option.correct && (
                  <X size={15} style={{ marginLeft: 'auto', color: 'var(--signal)', flexShrink: 0 }} />
                )}
              </button>
            );
          })}
        </div>

        {selected !== null && (
          <div className={`drill-feedback ${question.options[selected].correct ? 'good' : 'bad'}`}>
            <strong>
              {question.options[selected].correct ? 'That is the right move.' : 'Not quite — here is why.'}
            </strong>
            <p>{question.options[selected].feedback}</p>
            {!question.options[selected].correct && (
              <p className="small" style={{ marginTop: 8, color: 'var(--ink)' }}>
                <strong>What to do:</strong> {question.options[correctIndex].text}
              </p>
            )}
            <p className="tiny muted" style={{ marginTop: 10, lineHeight: 1.6 }}>
              {question.teach}
            </p>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <Button variant="primary" iconRight={ArrowRight} onClick={next}>
                {index + 1 === DRILL.length ? 'See results' : 'Next decision'}
              </Button>
            </div>
          </div>
        )}
      </section>

      <p className="tiny dim center" style={{ marginTop: 16 }}>
        Nothing is transmitted. This drill has no PHI and no backend.
      </p>
    </div>
  );
}
