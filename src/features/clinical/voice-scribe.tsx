"use client";

import { useMutation } from "@tanstack/react-query";
import { MicIcon, SquareIcon, UploadIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { AUDIO_ACCEPT, transcribeAudioFile } from "./audio-transcribe";

function mediaRecorderSupported(): boolean {
  return typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined" && typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

const subscribeNoop = () => () => undefined;

function audioExtension(mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mp4") || mime.includes("m4a")) return "m4a";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("wav")) return "wav";
  return "webm";
}

/**
 * Clinical voice scribe: records audio with MediaRecorder when supported (or accepts an audio file),
 * sends it to POST /v1/clinical/patients/{id}/transcribe and offers "Usar no Subjetivo".
 * It never saves the note automatically.
 */
export function VoiceScribe({ pid, onUseText }: { pid: string; onUseText: (text: string) => void }) {
  // Detected after hydration (server snapshot is always false) to avoid SSR/client mismatch.
  const canRecord = useSyncExternalStore(subscribeNoop, mediaRecorderSupported, () => false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const transcribe = useMutation({
    mutationFn: (file: File) => transcribeAudioFile(pid, file),
    onSuccess: (text) => {
      setError(null);
      setTranscript(text);
    },
    onError: (e) => {
      const message = e instanceof Error ? e.message : "Não foi possível transcrever o áudio agora.";
      setError(message);
      toast.error("Não foi possível transcrever o áudio", { description: message });
    },
  });

  useEffect(
    () => () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const transcribeFile = (file: File) => {
    setError(null);
    setTranscript(null);
    transcribe.mutate(file);
  };

  const startRecording = async () => {
    setError(null);
    setTranscript(null);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const file = new File([blob], `ditado.${audioExtension(mimeType)}`, { type: mimeType });
        transcribeFile(file);
      };
      streamRef.current = stream;
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      // Never leave the microphone active when recorder setup/start fails.
      stream?.getTracks().forEach((track) => track.stop());
      if (streamRef.current === stream) streamRef.current = null;
      recorderRef.current = null;
      setRecording(false);
      setError("Não foi possível acessar o microfone. Verifique a permissão ou anexe um arquivo de áudio.");
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  };

  const useTranscript = () => {
    if (!transcript) return;
    onUseText(transcript);
    toast.success("Transcrição inserida no Subjetivo. Revise antes de salvar.");
  };

  return (
    <div className="mt-4 rounded-xl border border-dashed bg-muted/20 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden>
            <MicIcon className="size-4" />
          </span>
          <div>
            <p className="text-sm font-semibold">Escriba por voz</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Grave um ditado ou anexe um áudio (WEBM, OGG, MP3, M4A ou WAV até 25 MB). A transcrição vai para o Subjetivo e não salva o prontuário automaticamente.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canRecord ? (
            recording ? (
              <Button size="sm" variant="destructive" onClick={stopRecording}>
                <SquareIcon aria-hidden />
                Parar gravação
              </Button>
            ) : (
              <Button size="sm" onClick={() => void startRecording()} disabled={transcribe.isPending}>
                <MicIcon aria-hidden />
                Gravar áudio
              </Button>
            )
          ) : null}
          <div className="flex items-center gap-2">
            <Label htmlFor="soap-audio-file" className="sr-only">
              Anexar arquivo de áudio
            </Label>
            <Input
              id="soap-audio-file"
              aria-label="Anexar arquivo de áudio"
              type="file"
              accept={AUDIO_ACCEPT}
              disabled={transcribe.isPending || recording}
              className="h-8 w-60 text-xs file:mr-2 file:text-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) transcribeFile(file);
              }}
            />
            {!canRecord ? <UploadIcon className="size-4 text-muted-foreground" aria-hidden /> : null}
          </div>
        </div>
      </div>

      {!canRecord ? (
        <p className="mt-2 text-xs text-muted-foreground">Gravação pelo microfone não está disponível neste navegador; anexe um arquivo de áudio abaixo.</p>
      ) : null}

      {recording ? (
        <div role="status" className="mt-3 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive">
          <span className="size-2 animate-pulse rounded-full bg-destructive" aria-hidden />
          Gravando… fale o ditado e clique em “Parar gravação”.
        </div>
      ) : null}

      {transcribe.isPending ? (
        <div className="mt-3">
          <LoadingState rows={1} label="Transcrevendo áudio…" />
        </div>
      ) : null}

      {error ? (
        <div className="mt-3">
          <ErrorState title="Não foi possível transcrever o áudio" description={error} className="py-5" />
        </div>
      ) : null}

      {transcript !== null && !transcribe.isPending ? (
        <div className="mt-3 rounded-xl border bg-card p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Transcrição</p>
          {transcript ? (
            <p className="mt-1 text-sm whitespace-pre-line">{transcript}</p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Não foi possível reconhecer fala no áudio. Tente gravar novamente ou anexar outro arquivo.</p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button size="sm" onClick={useTranscript} disabled={!transcript}>
              Usar no Subjetivo
            </Button>
            <Button size="sm" variant="outline" onClick={() => setTranscript(null)}>
              Descartar
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
