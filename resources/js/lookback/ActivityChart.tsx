import { ChartNoAxesColumnIncreasing } from 'lucide-react';
import { useRef, useState } from 'react';
import { compactCount, count, months, total, type Activity } from './archive';

type Props = { activity: Activity; scope: 'archive' | 'conversation'; onScope: (scope: Props['scope']) => void };

export function ActivityChart({ activity, scope, onScope }: Props) {
    const [inspected, setInspected] = useState<string | null>(null);
    const [focusedMonth, setFocusedMonth] = useState<string | null>(null);
    const bars = useRef<(HTMLButtonElement | null)[]>([]);
    const values = months(activity);
    const focusKey = values.some(({ key }) => key === focusedMonth) ? focusedMonth : values[0]?.key;
    const multipleYears = values[0]?.key.slice(0, 4) !== values.at(-1)?.key.slice(0, 4);
    const peak = Math.max(1, ...values.map(({ counts }) => total(counts)));
    const targetStep = peak / 4;
    const magnitude = 10 ** Math.floor(Math.log10(targetStep));
    const step = Math.max(1, Math.ceil(targetStep / magnitude) * magnitude);
    const ceiling = step * 4;
    const includesDirection = values.some(({ counts }) => counts.sent > 0 || counts.received > 0);
    const includesOther = values.some(({ counts }) => counts.other > 0);
    const labelSpacing = Math.ceil(values.length / 6);

    return (
        <section className="panel activity-panel" aria-labelledby="activity-heading">
            <div className="panel-heading">
                <div className="section-icon">
                    <ChartNoAxesColumnIncreasing size={17} />
                </div>
                <div>
                    <h2 id="activity-heading">Message activity</h2>
                    <p>Messages per month</p>
                </div>
            </div>
            <div className="chart-toolbar">
                <div className="segmented" aria-label="Activity scope">
                    <button
                        type="button"
                        aria-pressed={scope === 'archive'}
                        onClick={() => {
                            setInspected(null);
                            onScope('archive');
                        }}
                    >
                        All chats
                    </button>
                    <button
                        type="button"
                        aria-pressed={scope === 'conversation'}
                        onClick={() => {
                            setInspected(null);
                            onScope('conversation');
                        }}
                    >
                        Selected
                    </button>
                </div>
                <div className="chart-legend">
                    {includesDirection && (
                        <>
                            <span>
                                <i className="sent" /> Sent
                            </span>
                            <span>
                                <i className="received" /> Received
                            </span>
                        </>
                    )}
                    {includesOther && (
                        <span>
                            <i className="other" /> Sender unknown
                        </span>
                    )}
                </div>
            </div>
            {values.length ? (
                <div className="chart">
                    <div className="chart-axis" aria-hidden="true">
                        {[4, 3, 2, 1, 0].map((tick) => (
                            <span key={tick}>{compactCount(tick * step)}</span>
                        ))}
                    </div>
                    <div className="chart-plot">
                        <div className="chart-grid" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                            <i />
                            <i />
                        </div>
                        <div
                            className="chart-bars"
                            role="group"
                            aria-label="Monthly activity. Use the arrow keys to move between months."
                        >
                            {values.map(({ key, label, counts }, index) => {
                                const showLabel =
                                    index % labelSpacing === 0 ||
                                    (index === values.length - 1 && index % labelSpacing > 1);
                                const [month, year] = label.split(' ');
                                return (
                                    <div className="chart-column" key={key}>
                                        <button
                                            type="button"
                                            className="chart-bar"
                                            ref={(element) => {
                                                bars.current[index] = element;
                                            }}
                                            tabIndex={key === focusKey ? 0 : -1}
                                            onFocus={() => setFocusedMonth(key)}
                                            aria-label={`${label}, ${count(counts.sent)} sent, ${count(counts.received)} received${counts.other ? `, ${count(counts.other)} sender unknown` : ''}`}
                                            aria-pressed={inspected === key}
                                            onClick={() => setInspected(inspected === key ? null : key)}
                                            onKeyDown={(event) => {
                                                const monthKeys: Record<string, number> = {
                                                    ArrowLeft: Math.max(0, index - 1),
                                                    ArrowRight: Math.min(values.length - 1, index + 1),
                                                    Home: 0,
                                                    End: values.length - 1,
                                                };
                                                if (event.key === 'Escape') setInspected(null);
                                                if (Object.hasOwn(monthKeys, event.key)) {
                                                    event.preventDefault();
                                                    setInspected(null);
                                                    bars.current[monthKeys[event.key]]?.focus();
                                                }
                                            }}
                                        >
                                            <span className="bar-stack" aria-hidden="true">
                                                <i
                                                    className="sent"
                                                    style={{ height: `${(counts.sent / ceiling) * 100}%` }}
                                                />
                                                <i
                                                    className="received"
                                                    style={{ height: `${(counts.received / ceiling) * 100}%` }}
                                                />
                                                {counts.other > 0 && (
                                                    <i
                                                        className="other"
                                                        style={{ height: `${(counts.other / ceiling) * 100}%` }}
                                                    />
                                                )}
                                            </span>
                                            <span
                                                className={`chart-tooltip${inspected === key ? ' is-open' : ''}`}
                                                aria-hidden="true"
                                            >
                                                <strong>{label}</strong>
                                                <span>{count(total(counts))} messages</span>
                                                {includesDirection && (
                                                    <span>
                                                        {count(counts.sent)} sent · {count(counts.received)} received
                                                    </span>
                                                )}
                                            </span>
                                        </button>
                                        <span className="chart-month" aria-hidden="true">
                                            {showLabel && (multipleYears ? `${month} ’${year.slice(-2)}` : month)}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            ) : (
                <p className="empty-chart">No messages in this conversation yet.</p>
            )}
        </section>
    );
}
