import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { Camera, CameraOff, CheckCircle2, QrCode, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useStore } from '../lib/store';
import {
  crc32,
  fromBase64,
  toArrayBuffer,
  isSealed,
  openTransfer,
  randomCode,
  randomTransferId,
  sealForTransfer,
  toBase64,
} from '../lib/crypto';
import type { Patient } from '../lib/types';
import { Button, Field, Pill } from './ui';

const CHUNK = 620;
const MAX_FRAMES = 60;

async function compressPayload(text: string): Promise<string> {
  if (typeof CompressionStream === 'undefined') {
    return `RAW:${toBase64(new TextEncoder().encode(text))}`;
  }
  const stream = new Blob([toArrayBuffer(new TextEncoder().encode(text))])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return `GZ:${toBase64(new Uint8Array(buffer))}`;
}

async function decompressPayload(value: string): Promise<string> {
  if (value.startsWith('RAW:')) {
    return new TextDecoder().decode(fromBase64(value.slice(4)));
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress the transfer.');
  }
  const bytes = fromBase64(value.slice(3));
  const stream = new Blob([toArrayBuffer(bytes)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return new TextDecoder().decode(buffer);
}

export function QRRelay() {
  const { app, mergePatients, pushToast } = useStore();
  const patientsRef = useRef<Patient[]>(app.patients);
  patientsRef.current = app.patients;

  const [tab, setTab] = useState<'send' | 'receive'>('send');
  const [code, setCode] = useState(() => randomCode());
  const [frames, setFrames] = useState<string[]>([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const collectionRef = useRef<{ id: string; total: number; parts: Record<number, string> }>({
    id: '',
    total: 0,
    parts: {},
  });

  const [recvCode, setRecvCode] = useState('');
  const recvCodeRef = useRef('');
  recvCodeRef.current = recvCode;
  const [scanning, setScanning] = useState(false);
  const [received, setReceived] = useState(0);
  const [expected, setExpected] = useState(0);
  const [recvStatus, setRecvStatus] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    if (!frames.length) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    QRCode.toCanvas(canvas, frames[frameIndex], {
      errorCorrectionLevel: 'L',
      margin: 1,
      width: 520,
      color: { dark: '#06100d', light: '#f4f7f5' },
    }).catch(() => setError('This payload is too dense for a QR frame. Export the log as a file instead.'));
  }, [frames, frameIndex]);

  useEffect(() => {
    if (!frames.length) return;
    const interval = window.setInterval(() => {
      setFrameIndex((index) => (index + 1) % frames.length);
    }, 650);
    return () => window.clearInterval(interval);
  }, [frames]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function prepare() {
    setBusy(true);
    setError('');
    setNotice('');
    setFrames([]);
    setResult(null);
    try {
      if (!app.patients.length) throw new Error('There are no patient records to transfer yet.');
      const payload = {
        v: 1,
        sentAt: new Date().toISOString(),
        entity: app.entity.name,
        patients: app.patients,
      };
      const compressed = await compressPayload(JSON.stringify(payload));
      const sealed = await sealForTransfer({ data: compressed }, code);
      const text = JSON.stringify(sealed);
      const total = Math.ceil(text.length / CHUNK);
      if (total > MAX_FRAMES) {
        throw new Error('This log is too large for a single relay. Export it as a file instead.');
      }
      const id = randomTransferId();
      const next = Array.from({ length: total }, (_, index) => {
        const chunk = text.slice(index * CHUNK, (index + 1) * CHUNK);
        return `BCN1|${id}|${index}|${total}|${crc32(chunk)}|${chunk}`;
      });
      setFrames(next);
      setFrameIndex(0);
      setNotice(`Encrypted and split into ${total} frame${total === 1 ? '' : 's'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare the transfer.');
    } finally {
      setBusy(false);
    }
  }

  function stopScan() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }

  function handleFrame(raw: string) {
    if (!raw.startsWith('BCN1|')) return;
    const parts = raw.split('|');
    if (parts.length < 6) return;
    const id = parts[1];
    const index = Number(parts[2]);
    const total = Number(parts[3]);
    const checksum = Number(parts[4]);
    const chunk = parts.slice(5).join('|');
    if (!id || !Number.isInteger(index) || !Number.isInteger(total)) return;
    if (total < 1 || total > MAX_FRAMES || index < 0 || index >= total) return;
    if (crc32(chunk) !== checksum) return;

    const collection = collectionRef.current;
    if (collection.id && collection.id !== id) {
      collection.id = id;
      collection.total = total;
      collection.parts = {};
    }
    collection.id = id;
    collection.total = total;
    if (collection.parts[index] === undefined) {
      collection.parts[index] = chunk;
      const count = Object.keys(collection.parts).length;
      setReceived(count);
      setExpected(total);
      setRecvStatus(`Frame ${index + 1} of ${total} captured. Keep both screens steady.`);
    }
    if (Object.keys(collection.parts).length === total) {
      void finishTransfer();
    }
  }

  function scanFrame() {
    const video = videoRef.current;
    const canvas = scanCanvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    context.drawImage(video, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    const found = jsQR(image.data, width, height, { inversionAttempts: 'attemptBoth' });
    if (found?.data) handleFrame(found.data);
  }

  async function finishTransfer() {
    stopScan();
    const collection = collectionRef.current;
    setRecvStatus('All frames received. Decrypting…');
    try {
      const text = Array.from({ length: collection.total }, (_, index) => collection.parts[index]).join('');
      const sealed = JSON.parse(text);
      if (!isSealed(sealed)) throw new Error('The transfer did not contain a sealed payload.');
      const decoded = await openTransfer<{ data: string }>(sealed, recvCodeRef.current);
      const payload = JSON.parse(await decompressPayload(decoded.data)) as {
        patients?: Patient[];
        entity?: string;
      };
      const incoming = Array.isArray(payload.patients) ? payload.patients : [];
      const existing = new Set(patientsRef.current.map((patient) => patient.id));
      const fresh = incoming.filter((patient) => patient && patient.id && !existing.has(patient.id));
      mergePatients(incoming);
      setResult(
        `Received ${incoming.length} record${incoming.length === 1 ? '' : 's'} from ${payload.entity || 'the sending device'}. ${fresh.length} new record${fresh.length === 1 ? '' : 's'} merged; duplicates were skipped.`,
      );
      setRecvStatus('');
      setReceived(0);
      setExpected(0);
      collectionRef.current = { id: '', total: 0, parts: {} };
      pushToast(`${fresh.length} patient record${fresh.length === 1 ? '' : 's'} merged from the air-gap relay.`, 'ok');
    } catch {
      setCameraError('Could not decrypt the transfer. Check the 6-digit code and scan all frames again.');
      setRecvStatus('');
    }
  }

  async function startScan() {
    setCameraError('');
    setResult(null);
    if (recvCode.length !== 6) {
      setCameraError('Enter the 6-digit code shown on the sending device first.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('This browser does not expose a camera. Use the file export instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      collectionRef.current = { id: '', total: 0, parts: {} };
      setReceived(0);
      setExpected(0);
      setRecvStatus('Scanning. Point the camera at the sending screen.');
      setScanning(true);
      timerRef.current = window.setInterval(scanFrame, 220);
    } catch {
      setCameraError('Camera permission was refused or no camera is available. The export file still works.');
      setScanning(false);
    }
  }

  function switchTab(next: 'send' | 'receive') {
    setTab(next);
    stopScan();
  }

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 16 }}>
        <div className="segmented">
          <button type="button" className={tab === 'send' ? 'active' : undefined} onClick={() => switchTab('send')}>
            <QrCode size={13} /> Send records
          </button>
          <button
            type="button"
            className={tab === 'receive' ? 'active' : undefined}
            onClick={() => switchTab('receive')}
          >
            <Camera size={13} /> Receive records
          </button>
        </div>
        <Pill tone="safe" dot>
          Encrypted · no network
        </Pill>
      </div>

      {tab === 'send' ? (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <section className="card pad">
            <div className="eyebrow">Sending device</div>
            <h3 style={{ fontSize: 19, marginTop: 8 }}>Turn the log into light.</h3>
            <p className="small muted" style={{ marginTop: 6, lineHeight: 1.6 }}>
              Records are gzip-compressed, sealed with AES-256-GCM, split into frames and checksummed
              with CRC32. The receiving device only needs a camera and the code below.
            </p>
            <div className="banner" style={{ marginTop: 16 }}>
              <TriangleAlert size={15} />
              <div>
                <span className="banner-title">Line of sight only.</span>
                Anyone who can see both screens can scan the frames. The 6-digit code protects the
                contents; it does not hide that a transfer happened.
              </div>
            </div>

            <div className="row-between" style={{ marginTop: 18 }}>
              <div>
                <div className="eyebrow">Transfer code</div>
                <div className="qr-code" style={{ marginTop: 4 }}>
                  {code.slice(0, 3)} {code.slice(3)}
                </div>
              </div>
              <Button
                variant="quiet"
                size="sm"
                icon={RefreshCw}
                onClick={() => {
                  setCode(randomCode());
                  setFrames([]);
                  setNotice('');
                  setError('');
                  setResult(null);
                }}
              >
                New code
              </Button>
            </div>

            <Button
              variant="primary"
              block
              icon={QrCode}
              onClick={prepare}
              loading={busy}
              disabled={busy}
              style={{ marginTop: 16 }}
            >
              {frames.length ? 'Regenerate frames' : 'Prepare encrypted transfer'}
            </Button>

            {notice && <p className="small mint" style={{ marginTop: 10 }}>{notice}</p>}
            {error && <p className="small danger-text" style={{ marginTop: 10 }}>{error}</p>}

            {frames.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div className="row-between tiny mono dim">
                  <span>FRAME {frameIndex + 1} / {frames.length}</span>
                  <span>LOOPING · 650MS</span>
                </div>
                <div className="qr-progress">
                  {frames.slice(0, 40).map((_, index) => (
                    <i key={index} className={index === frameIndex ? 'got' : undefined} />
                  ))}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  block
                  style={{ marginTop: 10 }}
                  onClick={() => {
                    setFrames([]);
                    setNotice('');
                  }}
                >
                  Stop broadcasting
                </Button>
              </div>
            )}
          </section>

          <section className="card pad">
            {frames.length > 0 ? (
              <>
                <div className="qr-stage">
                  <canvas ref={canvasRef} aria-label="Animated QR transfer frames" />
                </div>
                <p className="tiny dim center" style={{ marginTop: 10, lineHeight: 1.5 }}>
                  Hold steady. The receiver needs every frame once; they cycle automatically.
                </p>
              </>
            ) : (
              <div className="empty" style={{ minHeight: 300, display: 'grid', placeItems: 'center' }}>
                <div>
                  <div className="empty-icon">
                    <QrCode size={18} />
                  </div>
                  <h3>Your frames appear here</h3>
                  <p>Prepare a transfer to generate the animated QR code.</p>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <section className="card pad">
            <div className="eyebrow">Receiving device</div>
            <h3 style={{ fontSize: 19, marginTop: 8 }}>Point, don’t connect.</h3>
            <p className="small muted" style={{ marginTop: 6, lineHeight: 1.6 }}>
              Enter the code from the sending screen, then scan the cycling frames. Records merge by
              ID, so re-scanning will not create duplicates.
            </p>
            <div style={{ maxWidth: 240, marginTop: 16 }}>
              <Field label="6-digit transfer code">
                <input
                  className="input"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="000000"
                  value={recvCode}
                  onChange={(event) => setRecvCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={scanning}
                />
              </Field>
            </div>

            <div className="hero-actions" style={{ marginTop: 14 }}>
              {!scanning ? (
                <Button variant="primary" icon={Camera} onClick={startScan} disabled={recvCode.length !== 6}>
                  Start camera
                </Button>
              ) : (
                <Button variant="secondary" icon={CameraOff} onClick={stopScan}>
                  Stop camera
                </Button>
              )}
            </div>

            {cameraError && (
              <div className="banner warn" style={{ marginTop: 14 }}>
                <TriangleAlert size={15} />
                <div>{cameraError}</div>
              </div>
            )}

            {(received > 0 || scanning) && (
              <div style={{ marginTop: 16 }}>
                <div className="row-between tiny mono dim">
                  <span>FRAMES RECEIVED</span>
                  <span>
                    {received} / {expected || '—'}
                  </span>
                </div>
                <div className="qr-progress">
                  {Array.from({ length: expected || 0 }).map((_, index) => (
                    <i key={index} className={index < received ? 'got' : undefined} />
                  ))}
                </div>
                <p className="small muted" style={{ marginTop: 8 }}>{recvStatus}</p>
              </div>
            )}

            {result && (
              <div className="banner safe" style={{ marginTop: 16 }}>
                <CheckCircle2 size={15} />
                <div>
                  <span className="banner-title">Transfer complete</span>
                  {result}
                </div>
              </div>
            )}

            <p className="tiny dim" style={{ marginTop: 16, lineHeight: 1.6 }}>
              Camera frames are analyzed in memory and never uploaded. Nothing is written until the
              full payload decrypts and its frame checksums match.
            </p>
          </section>

          <section className="card pad">
            <video ref={videoRef} className="qr-video" muted playsInline aria-label="Camera preview" />
            <canvas ref={scanCanvasRef} style={{ display: 'none' }} aria-hidden="true" />
            {!scanning && (
              <div className="banner" style={{ marginTop: 12 }}>
                <ShieldCheck size={15} />
                <div>The camera only runs while the receiver is scanning. Stop it at any time.</div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
