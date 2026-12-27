import { useCallback, useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';
import { bleService } from '../../services/ble';
import type { Telemetry } from '../../types';
import { probeToLambda } from '../dashboard/afr';

const SAMPLE_INTERVAL_MS = 500;
const MAX_SAMPLES = 600;

const CSV_HEADER =
  'timestamp,rpm,tps_pct,raw_tps_v,lambda_approx,temp_c,battery_v,injection_ms,injection_corr_ms,map_index';

function csvRow(sample: Telemetry): string {
  const lambda =
    sample.probe !== undefined ? probeToLambda(sample.probe).toFixed(3) : '';
  return [
    new Date(sample.timestamp).toISOString(),
    Math.round(sample.rpm),
    sample.tps !== undefined ? sample.tps.toFixed(1) : '',
    sample.rawTps !== undefined ? sample.rawTps.toFixed(3) : '',
    lambda,
    sample.temperature > 0 ? Math.round(sample.temperature) : '',
    sample.battery > 0 ? sample.battery.toFixed(2) : '',
    sample.injection !== undefined ? sample.injection.toFixed(3) : '',
    sample.injectionCorrection !== undefined
      ? sample.injectionCorrection.toFixed(3)
      : '',
    sample.mapIndex !== undefined ? sample.mapIndex : '',
  ].join(',');
}

/** Grava amostras reais de TFAD e exporta em CSV por compartilhamento nativo. */
export function useTelemetryRecorder() {
  const [recording, setRecording] = useState(false);
  const [count, setCount] = useState(0);
  const samples = useRef<Telemetry[]>([]);
  const lastAt = useRef(0);
  const sessionRef = useRef(0);

  useEffect(() => {
    if (!recording) {
      return;
    }
    const activeSession = sessionRef.current;
    return bleService.onTelemetry(sample => {
      if (sessionRef.current !== activeSession) {
        return;
      }
      const now = Date.now();
      if (now - lastAt.current < SAMPLE_INTERVAL_MS) {
        return;
      }
      lastAt.current = now;
      if (samples.current.length >= MAX_SAMPLES) {
        return;
      }
      samples.current.push(sample);
      setCount(samples.current.length);
    });
  }, [recording]);

  const start = useCallback(() => {
    sessionRef.current += 1;
    samples.current = [];
    lastAt.current = 0;
    setCount(0);
    setRecording(true);
  }, []);

  const stopAndShare = useCallback(async () => {
    sessionRef.current += 1;
    setRecording(false);
    const rows = samples.current;
    samples.current = [];
    lastAt.current = 0;
    setCount(0);
    if (!rows.length) {
      return;
    }
    const csv = [CSV_HEADER, ...rows.map(csvRow)].join('\n');
    try {
      await Share.share({ title: 'Speedbike+ telemetria', message: csv });
    } catch (error) {
      console.warn('[telemetryRecorder] falha ao compartilhar CSV', error);
    }
  }, []);

  return { recording, count, start, stopAndShare };
}
