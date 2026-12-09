import { Head } from '@inertiajs/react';
import {
    Activity,
    ArrowDownWideNarrow,
    ArrowLeft,
    ArrowRight,
    CalendarDays,
    ChevronDown,
    ChevronRight,
    FolderArchive,
    History,
    LockKeyhole,
    MessageCircle,
    MessagesSquare,
    Search,
    X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ActivityChart } from '../lookback/ActivityChart';
import {
    count,
    date,
    initials,
    searchable,
    time,
    total,
    type Archive,
    type Conversation,
    type Message,
} from '../lookback/archive';

type Props = { archive: Archive | null; error: string | null };
type Sort = 'sent' | 'total' | 'oldest' | 'recent';
const pageSize = 6;

function chronological(a: number | null, b: number | null, ascending: boolean) {
    if (a === null) return b === null ? 0 : 1;
    if (b === null) return -1;
    return ascending ? a - b : b - a;
}

function compare(sort: Sort, a: Conversation, b: Conversation) {
    switch (sort) {
        case 'sent':
            return b.counts.sent - a.counts.sent || total(b.counts) - total(a.counts);
        case 'total':
            return total(b.counts) - total(a.counts);
        case 'oldest':
            return chronological(a.first?.timestamp ?? null, b.first?.timestamp ?? null, true);
        case 'recent':
            return chronological(a.last, b.last, false);
    }
}

function Avatar({ conversation, large = false }: { conversation: Conversation; large?: boolean }) {
    return (
        <span aria-hidden="true" className={`avatar avatar-${conversation.id % 6}${large ? ' avatar-large' : ''}`}>
            {initials(conversation.name)}
        </span>
    );
}

function firstMessageFallback(message: Message) {
    if (message.isUnsent) return 'This message was unsent.';
    if (message.kind === 'media') return 'This attachment is unavailable in the export.';
    return 'The archive has no text for this entry.';
}

function MessageImage({ conversation, index }: { conversation: number; index: number }) {
    const [unavailable, setUnavailable] = useState(false);
    return unavailable ? (
        <p>This image could not be opened.</p>
    ) : (
        <img
            className="first-image"
            src={`/conversations/${conversation}/first-message/images/${index}`}
            loading="lazy"
            alt={`First message photo ${index + 1}`}
            onError={() => setUnavailable(true)}
        />
    );
}

function FirstMessage({
    conversation,
    owner,
    detailRef,
    onBack,
}: {
    conversation: Conversation;
    owner: string | null;
    detailRef: React.RefObject<HTMLElement | null>;
    onBack: () => void;
}) {
    const first = conversation.first;
    return (
        <section className="panel first-panel" ref={detailRef} tabIndex={-1} aria-labelledby="first-heading">
            <button type="button" className="back-to-list" onClick={onBack}>
                <ArrowLeft size={15} /> Conversations
            </button>
            <div className="panel-heading">
                <div className="section-icon">
                    <History size={18} />
                </div>
                <div>
                    <h2 id="first-heading">First message</h2>
                </div>
            </div>
            <div className="first-person">
                <Avatar conversation={conversation} large />
                <div>
                    <h3>{conversation.name}</h3>
                    <p>
                        {count(total(conversation.counts))} exchanged <span aria-hidden="true">·</span>{' '}
                        {count(conversation.activeDays)} active {conversation.activeDays === 1 ? 'day' : 'days'}
                    </p>
                </div>
            </div>
            {first ? (
                <>
                    <div className="message-date">
                        <CalendarDays size={14} />
                        <time dateTime={new Date(first.timestamp).toISOString()}>
                            {date(first.timestamp)} at {time(first.timestamp)} ICT
                        </time>
                    </div>
                    <div className="first-message">
                        <div className="message-sender">
                            {first.sender === owner ? 'You' : first.sender || 'Unknown sender'}
                        </div>
                        {first.text && !first.isUnsent ? (
                            <blockquote dir="auto">{first.text}</blockquote>
                        ) : (
                            first.images === 0 && <p>{firstMessageFallback(first)}</p>
                        )}
                        {Array.from({ length: first.images }, (_, index) => (
                            <MessageImage
                                key={`${conversation.id}-${index}`}
                                conversation={conversation.id}
                                index={index}
                            />
                        ))}
                    </div>
                </>
            ) : (
                <p className="empty-detail">This conversation has no messages in the archive.</p>
            )}
        </section>
    );
}

function Dashboard({ archive }: { archive: Archive }) {
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState<Sort>('sent');
    const [page, setPage] = useState(0);
    const [selectedId, setSelectedId] = useState(archive.conversations[0]?.id);
    const [scope, setScope] = useState<'archive' | 'conversation'>('archive');
    const detailRef = useRef<HTMLElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const selectedRowRef = useRef<HTMLButtonElement>(null);
    const matches = searchable(query);
    const sorted = [...archive.conversations].sort((a, b) => compare(sort, a, b) || a.id - b.id);
    const visible = sorted.filter(({ name, participants }) =>
        searchable([name, ...participants.filter((participant) => participant !== archive.owner)].join(' ')).includes(
            matches,
        ),
    );
    const selected = archive.conversations.find(({ id }) => id === selectedId);
    const pageCount = Math.ceil(visible.length / pageSize);
    const rows = visible.slice(page * pageSize, (page + 1) * pageSize);
    const sentKnown = archive.owner !== null;

    function pick(id: number, fromKeyboard: boolean) {
        setSelectedId(id);
        if (fromKeyboard || window.matchMedia('(max-width: 850px)').matches) {
            requestAnimationFrame(() => {
                detailRef.current?.focus({ preventScroll: true });
                detailRef.current?.scrollIntoView({ block: 'start' });
            });
        }
    }

    return (
        <>
            <section className="metrics" aria-label="Archive totals">
                <div className="metric">
                    <span className="metric-icon metric-green">
                        <MessagesSquare size={19} />
                    </span>
                    <div>
                        <p>Messages exchanged</p>
                        <strong>{count(total(archive.totals))}</strong>
                    </div>
                </div>
                <div className="metric">
                    <span className="metric-icon metric-lilac">
                        <MessageCircle size={19} />
                    </span>
                    <div>
                        <p>Conversations</p>
                        <strong>{count(archive.conversations.length)}</strong>
                    </div>
                </div>
                <div className="metric">
                    <span className="metric-icon metric-peach">
                        <CalendarDays size={19} />
                    </span>
                    <div>
                        <p>Active days</p>
                        <strong>{count(archive.activeDays)}</strong>
                    </div>
                </div>
            </section>

            <div className="dashboard-grid">
                <section
                    className="panel conversations-panel"
                    id="conversations"
                    aria-labelledby="conversations-heading"
                >
                    <div className="panel-heading">
                        <div className="section-icon">
                            <MessagesSquare size={17} />
                        </div>
                        <div>
                            <h2 id="conversations-heading">Conversations</h2>
                        </div>
                    </div>
                    {!sentKnown && (
                        <p className="owner-note">
                            Set <code>MESSENGER_OWNER</code> to see messages sent and received.
                        </p>
                    )}
                    <div className="conversation-tools">
                        <div className="search">
                            <Search size={17} aria-hidden="true" />
                            <input
                                ref={searchRef}
                                aria-label="Search conversations"
                                placeholder="Search by name"
                                type="search"
                                value={query}
                                onChange={(event) => {
                                    setQuery(event.target.value);
                                    setPage(0);
                                }}
                            />
                            {query && (
                                <button
                                    type="button"
                                    aria-label="Clear search"
                                    onClick={() => {
                                        setQuery('');
                                        setPage(0);
                                        searchRef.current?.focus();
                                    }}
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                        <label className="sort">
                            <ArrowDownWideNarrow size={16} aria-hidden="true" />
                            <select
                                aria-label="Sort conversations"
                                value={sentKnown ? sort : sort === 'sent' ? 'total' : sort}
                                onChange={(event) => {
                                    setSort(event.target.value as Sort);
                                    setPage(0);
                                }}
                            >
                                {sentKnown && <option value="sent">Most sent</option>}
                                <option value="total">Most exchanged</option>
                                <option value="oldest">Earliest first</option>
                                <option value="recent">Most recent</option>
                            </select>
                            <ChevronDown size={14} className="select-chevron" aria-hidden="true" />
                        </label>
                    </div>
                    <div className="conversation-labels" aria-hidden="true">
                        <span>Conversation</span>
                        {sentKnown && <span>Sent</span>}
                        <span>Exchanged</span>
                        <span />
                    </div>
                    {rows.length > 0 ? (
                        <ul className="conversation-list">
                            {rows.map((conversation) => (
                                <li key={conversation.id}>
                                    <button
                                        className="conversation-row"
                                        type="button"
                                        ref={conversation.id === selectedId ? selectedRowRef : undefined}
                                        aria-pressed={conversation.id === selectedId}
                                        onClick={(event) => pick(conversation.id, event.detail === 0)}
                                    >
                                        <Avatar conversation={conversation} />
                                        <span className="contact">
                                            <strong>{conversation.name}</strong>
                                            <small>
                                                {conversation.first
                                                    ? `Since ${date(conversation.first.timestamp)}`
                                                    : 'No messages'}
                                            </small>
                                        </span>
                                        {sentKnown && (
                                            <span className="row-count sent-count">
                                                {count(conversation.counts.sent)}
                                                <span className="sr-only"> sent</span>
                                            </span>
                                        )}
                                        <span className="row-count exchanged-count">
                                            {count(total(conversation.counts))}
                                            <span className="sr-only"> exchanged</span>
                                        </span>
                                        <ChevronRight size={16} className="row-arrow" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="empty-conversations">
                            <Search size={24} />
                            <strong>No results</strong>
                            <p>Try a different name.</p>
                            <button
                                type="button"
                                onClick={() => {
                                    setQuery('');
                                    setPage(0);
                                    searchRef.current?.focus();
                                }}
                            >
                                Clear search
                            </button>
                        </div>
                    )}
                    <div className="pagination">
                        <span aria-live="polite">
                            {rows.length
                                ? `${page * pageSize + 1}–${page * pageSize + rows.length} of ${visible.length} conversations`
                                : '0 results'}
                        </span>
                        <div>
                            <button
                                type="button"
                                aria-label="Previous conversations"
                                disabled={page === 0}
                                onClick={() => setPage(page - 1)}
                            >
                                <ArrowLeft size={16} />
                            </button>
                            <button
                                type="button"
                                aria-label="Next conversations"
                                disabled={page + 1 >= pageCount}
                                onClick={() => setPage(page + 1)}
                            >
                                <ArrowRight size={16} />
                            </button>
                        </div>
                    </div>
                </section>

                <div className="insights">
                    <ActivityChart
                        activity={scope === 'conversation' ? (selected?.activity ?? {}) : archive.activity}
                        scope={scope}
                        onScope={setScope}
                    />
                    {selected && (
                        <FirstMessage
                            conversation={selected}
                            owner={archive.owner}
                            detailRef={detailRef}
                            onBack={() => (selectedRowRef.current ?? searchRef.current)?.focus()}
                        />
                    )}
                </div>
            </div>
        </>
    );
}

export default function Lookback({ archive, error }: Props) {
    return (
        <>
            <Head title="Messenger Lookback" />
            <header className="topbar">
                <div className="shell topbar-inner">
                    <div className="wordmark">
                        <span className="brand-icon">
                            <MessageCircle size={21} strokeWidth={2.25} />
                            <span />
                        </span>
                        <span>
                            Messenger <strong>Lookback</strong>
                        </span>
                    </div>
                    <div className="archive-status">
                        <LockKeyhole size={13} /> Local archive
                    </div>
                </div>
            </header>
            <main className="shell dashboard">
                <section className="hero" aria-labelledby="page-title">
                    <div className="hero-art" aria-hidden="true" />
                    <div className="hero-content">
                        <div className="hero-label">
                            <Activity size={15} /> Messenger history
                        </div>
                        <h1 id="page-title">
                            Every conversation
                            <br className="hero-break" /> <em>has a beginning.</em>
                        </h1>
                        <p>
                            A look back at who you talked to, how often,
                            <br className="hero-break" /> and what started it all.
                        </p>
                    </div>
                    {archive?.first != null && archive.last != null && (
                        <div className="hero-range">
                            <CalendarDays size={15} />{' '}
                            <span>
                                {date(archive.first)} <span aria-hidden="true">–</span> {date(archive.last)}
                            </span>
                        </div>
                    )}
                </section>
                {archive ? (
                    <Dashboard archive={archive} />
                ) : (
                    <section className="panel archive-empty">
                        <div className="section-icon">
                            <FolderArchive size={22} />
                        </div>
                        <h2>Archive unavailable</h2>
                        <p>{error ?? 'The Messenger export could not be loaded.'}</p>
                        <p>
                            Set <code>MESSENGER_ARCHIVE</code> to your ZIP file in <code>.env</code>, then restart the
                            app.
                        </p>
                    </section>
                )}
                <footer className="dashboard-footer">
                    <span>
                        <LockKeyhole size={13} /> Messages stay on this device
                    </span>
                    <span>Times shown in Bangkok time</span>
                </footer>
            </main>
        </>
    );
}
