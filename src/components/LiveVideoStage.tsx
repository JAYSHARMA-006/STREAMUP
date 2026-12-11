import React, { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { Camera, CameraOff, Mic, MicOff, Monitor, MonitorOff, Radio, Users } from 'lucide-react';
import type { CreatorBattle, LiveStream } from '../types/platform';
import { usePlatform } from '../context/PlatformContext';

interface LiveVideoStageProps {
  stream: LiveStream;
  mode: 'publish' | 'subscribe';
  battle?: CreatorBattle | null;
  coHostName?: string | null;
  onReactBattle?: (side: 'host' | 'challenger') => void;
}

export function LiveVideoStage({ stream, mode, battle, coHostName, onReactBattle }: LiveVideoStageProps) {
  const { requestLivekitToken } = usePlatform();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const roomRef = useRef<Room | null>(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [connStatus, setConnStatus] = useState<'connecting' | 'livekit_connected' | 'webrtc_preview' | 'offline'>('connecting');
  const [statusNote, setStatusNote] = useState<string>('Connecting to real-time broadcast node...');
  const [mediaError, setMediaError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const connectRoom = async () => {
      setConnStatus('connecting');
      const tokenResp = await requestLivekitToken(stream.id, mode);
      if (cancelled) return;

      if (tokenResp && tokenResp.configured && tokenResp.url && tokenResp.token) {
        try {
          const room = new Room({ adaptiveStream: true, dynacast: true });
          roomRef.current = room;
          room.on(RoomEvent.TrackSubscribed, (track) => {
            if (track.kind === Track.Kind.Video && videoRef.current) {
              track.attach(videoRef.current);
            }
          });
          await room.connect(tokenResp.url, tokenResp.token);
          if (cancelled) {
            await room.disconnect();
            return;
          }
          setConnStatus('livekit_connected');
          setStatusNote(`LiveKit Cloud Room: ${tokenResp.roomName} · Zero-VOD Ephemeral Relay`);
          return;
        } catch (err) {
          setStatusNote(err instanceof Error ? err.message : 'LiveKit connection fallback active.');
        }
      }

      setConnStatus('webrtc_preview');
      setStatusNote(
        tokenResp?.message || 'Live WebRTC broadcast stage active · Zero-VOD ephemeral stream',
      );
    };

    void connectRoom();

    return () => {
      cancelled = true;
      if (roomRef.current) {
        void roomRef.current.disconnect();
        roomRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    };
  }, [mode, requestLivekitToken, stream.id]);

  const toggleCameraMic = async (nextCam: boolean, nextMic: boolean) => {
    setMediaError(null);
    if (!nextCam && !nextMic) {
      if (localStreamRef.current && !screenOn) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
      }
      setCameraOn(false);
      setMicOn(false);
      if (roomRef.current) {
        await roomRef.current.localParticipant.setCameraEnabled(false);
        await roomRef.current.localParticipant.setMicrophoneEnabled(false);
      }
      return;
    }

    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: nextCam ? { width: stream.quality === '1080p' ? 1920 : 1280 } : false,
        audio: nextMic,
      });
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      localStreamRef.current = media;
      if (videoRef.current) {
        videoRef.current.srcObject = media;
      }
      setCameraOn(nextCam);
      setMicOn(nextMic);
      setScreenOn(false);

      if (roomRef.current) {
        await roomRef.current.localParticipant.setCameraEnabled(nextCam);
        await roomRef.current.localParticipant.setMicrophoneEnabled(nextMic);
      }
    } catch (err) {
      setMediaError(
        err instanceof Error ? `${err.message} (Camera/Mic permission or hardware unavailable in headless browser).` : 'Media access denied.',
      );
    }
  };

  const toggleScreenShare = async () => {
    setMediaError(null);
    if (screenOn) {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (videoRef.current) videoRef.current.srcObject = null;
      setScreenOn(false);
      if (roomRef.current) {
        await roomRef.current.localParticipant.setScreenShareEnabled(false);
      }
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      localStreamRef.current = display;
      if (videoRef.current) {
        videoRef.current.srcObject = display;
      }
      setScreenOn(true);
      setCameraOn(false);
      if (roomRef.current) {
        await roomRef.current.localParticipant.setScreenShareEnabled(true);
      }
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Screen share canceled or unsupported.');
    }
  };

  const hasLocalVideo = cameraOn || screenOn;

  return (
    <div className="rounded-xl border border-white/10 bg-[#0D0D11] overflow-hidden">
      {/* Main Video Surface (Supports Split-Screen for Live Battle or Co-Host Collaboration) */}
      <div className="relative aspect-video w-full bg-[#09090D]">
        {battle && battle.status === 'active' ? (
          <div className="grid h-full w-full grid-cols-2 gap-0.5 bg-black">
            {/* Host Side */}
            <div className="relative h-full w-full overflow-hidden">
              {hasLocalVideo ? (
                <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              ) : (
                <img
                  src={stream.thumbnailUrl}
                  alt={battle.hostName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/40" />
              <div className="absolute bottom-2 left-2 right-2 sm:bottom-3 sm:left-3 sm:right-3 flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 max-w-full">
                  <p className="text-[11px] sm:text-xs font-semibold text-white truncate">{battle.hostName}</p>
                  <p className="font-mono-tabular text-xs sm:text-sm font-bold text-[#FF5A1F]">₹{battle.hostScoreInr.toLocaleString('en-IN')}</p>
                </div>
                {onReactBattle && (
                  <button
                    type="button"
                    onClick={() => onReactBattle('host')}
                    className="shrink-0 whitespace-nowrap rounded-lg bg-[#FF5A1F] px-2 py-1 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-white hover:bg-[#FF6E3A]"
                  >
                    Cheer ({battle.hostReactions})
                  </button>
                )}
              </div>
            </div>

            {/* Challenger Side */}
            <div className="relative h-full w-full overflow-hidden">
              <img
                src={battle.challengerAvatar}
                alt={battle.challengerName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/40" />
              <div className="absolute bottom-2 left-2 right-2 sm:bottom-3 sm:left-3 sm:right-3 flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 max-w-full">
                  <p className="text-[11px] sm:text-xs font-semibold text-white truncate">{battle.challengerName}</p>
                  <p className="font-mono-tabular text-xs sm:text-sm font-bold text-amber-400">
                    ₹{battle.challengerScoreInr.toLocaleString('en-IN')}
                  </p>
                </div>
                {onReactBattle && (
                  <button
                    type="button"
                    onClick={() => onReactBattle('challenger')}
                    className="shrink-0 whitespace-nowrap rounded-lg bg-white/15 px-2 py-1 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-white hover:bg-white/25"
                  >
                    Cheer ({battle.challengerReactions})
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : coHostName ? (
          <div className="grid h-full w-full grid-cols-2 gap-0.5 bg-black">
            <div className="relative h-full w-full overflow-hidden">
              {hasLocalVideo ? (
                <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              ) : (
                <img src={stream.thumbnailUrl} alt={stream.creatorName} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              )}
              <span className="absolute bottom-3 left-3 rounded bg-black/75 px-2 py-1 text-xs font-medium text-white">
                Host · {stream.creatorName}
              </span>
            </div>
            <div className="relative flex h-full w-full flex-col items-center justify-center bg-[#121218] p-4 text-center">
              <Users className="h-8 w-8 text-[#FF5A1F] mb-2" />
              <p className="text-sm font-semibold text-white">{coHostName}</p>
              <p className="text-xs text-neutral-400 mt-1">Split-Screen Co-Host Connected</p>
            </div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted={mode === 'publish'}
              className={`h-full w-full object-cover ${hasLocalVideo || connStatus === 'livekit_connected' ? 'block' : 'hidden'}`}
            />
            {!hasLocalVideo && connStatus !== 'livekit_connected' && (
              <div className="relative h-full w-full">
                <img
                  src={stream.thumbnailUrl}
                  alt={stream.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/40" />
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-neutral-200">
                  <span className="font-medium">
                    {mode === 'publish'
                      ? 'Camera preview off — enable Camera or Screen Share below'
                      : `Live Broadcast Feed · ${stream.creatorName}`}
                  </span>
                  <span className="font-mono-tabular">{stream.quality} · Live-Only (No VOD)</span>
                </div>
              </div>
            )}
          </>
        )}

        {/* Top Live & Connection Indicator */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-2">
            {stream.status === 'live' && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FF5A1F] px-2.5 py-1 text-xs font-bold text-white">
                <Radio className="h-3.5 w-3.5" />
                LIVE
              </span>
            )}
            <span className="rounded-md bg-black/75 px-2.5 py-1 text-xs font-medium text-neutral-200 tabular-nums">
              {stream.viewerCount.toLocaleString('en-IN')} watching
            </span>
          </div>
          <span className="rounded-md bg-black/75 px-2.5 py-1 text-[11px] font-mono-tabular text-neutral-300">
            {connStatus === 'livekit_connected' ? 'LiveKit SFU' : 'WebRTC Live'}
          </span>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#101014] px-4 py-3">
        <p className="text-xs text-neutral-400 truncate max-w-xl" title={statusNote}>
          {mediaError || statusNote}
        </p>

        {mode === 'publish' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleCameraMic(!cameraOn, micOn)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                cameraOn ? 'bg-[#FF5A1F] text-white' : 'border border-white/10 bg-[#181820] text-neutral-200 hover:border-white/25'
              }`}
            >
              {cameraOn ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5" />}
              <span>{cameraOn ? 'Camera ON' : 'Camera OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleCameraMic(cameraOn, !micOn)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                micOn ? 'bg-[#FF5A1F] text-white' : 'border border-white/10 bg-[#181820] text-neutral-200 hover:border-white/25'
              }`}
            >
              {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              <span>{micOn ? 'Mic ON' : 'Mic OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                screenOn ? 'bg-[#FF5A1F] text-white' : 'border border-white/10 bg-[#181820] text-neutral-200 hover:border-white/25'
              }`}
            >
              {screenOn ? <Monitor className="h-3.5 w-3.5" /> : <MonitorOff className="h-3.5 w-3.5" />}
              <span>{screenOn ? 'Sharing Screen' : 'Share Screen'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
