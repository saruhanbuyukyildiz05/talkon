"use client";

import React, { useState } from "react";
import { 
  Radio, 
  Sparkles, 
  ArrowLeft,
  Share2,
  ShieldCheck
} from "lucide-react";
import { TalkOnRoom, TalkOnUser, TalkOnComment, TalkOnInvitation } from "@/types/talkon";
import { countWords } from "@/lib/utils";
import { 
  persistRoom, 
  persistComment, 
  persistInvitation, 
  ensureProfile,
  endRoom,
  fetchRoomsFromDb, 
  fetchCommentsFromDb 
} from "@/lib/talkonService";
import { useTalkOnRealtime } from "@/lib/useTalkOnRealtime";
import { useRoomStagePresence } from "@/lib/useRoomStagePresence";
import { isSupabaseConfigured } from "@/lib/supabase";
import { RoomStage } from "@/components/RoomStage";
import { CommentStream } from "@/components/CommentStream";
import { ControlsBar } from "@/components/ControlsBar";
import { MicCheckModal } from "@/components/MicCheckModal";
import { InvitationBanner } from "@/components/InvitationBanner";
import { IdentitySwitcher } from "@/components/IdentitySwitcher";
import { DiscoveryFeed } from "@/components/DiscoveryFeed";
import { CreateRoomModal } from "@/components/CreateRoomModal";
import {
  LiveKitAudioSession,
  type LiveKitParticipantInfo,
} from "@/components/LiveKitAudioSession";

// Predefined A/B test identities (as defined in TalkOn Master Spec M0)
const initialIdentities: TalkOnUser[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    handle: "Saru #01",
    avatarSeed: "SaruMod",
    role: "moderator",
    isAnonymous: false,
    speakerState: "live_speaker",
    isMuted: false,
    isSpeaking: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    handle: "GeceBaykuşu #14",
    avatarSeed: "GeceBaykusu",
    role: "listener",
    isAnonymous: true,
    speakerState: "idle",
    isMuted: true,
    isSpeaking: false,
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    handle: "MeraklıPusula #88",
    avatarSeed: "MerakliPusula",
    role: "listener",
    isAnonymous: true,
    speakerState: "idle",
    isMuted: true,
    isSpeaking: false,
  },
];

// Predefined rooms from TalkOn specification (Discovery)
const initialRooms: TalkOnRoom[] = [
  {
    id: "room-tr-gundem",
    title: "TR. Türkiye Gündemi, Teknoloji ve Gelecek",
    topic: "Gündem",
    country: "Türkiye",
    language: "Türkçe",
    moderatorId: "00000000-0000-4000-8000-000000000001",
    moderatorHandle: "Saru #01",
    maxSpeakers: 5,
    activeSpeakersCount: 1,
    listenersCount: 14,
    isLive: true,
    createdAt: 1732100000000,
  },
  {
    id: "room-fr-eco",
    title: "France Economy: Perspectives & Inflation 2026",
    topic: "Ekonomi & Finans",
    country: "France",
    language: "Français",
    moderatorId: "user-fr-1",
    moderatorHandle: "Pierre_Echo #09",
    maxSpeakers: 4,
    activeSpeakersCount: 2,
    listenersCount: 8,
    isLive: true,
    createdAt: 1732100000000,
  },
  {
    id: "room-night-confessions",
    title: "Gece İtirafları: Anonim Mikrofon & Hayat Hikayeleri",
    topic: "Gece İtirafları",
    country: "Türkiye",
    language: "Türkçe",
    moderatorId: "user-mod-2",
    moderatorHandle: "Nocturne #99",
    maxSpeakers: 3,
    activeSpeakersCount: 1,
    listenersCount: 27,
    isLive: true,
    createdAt: 1732100000000,
  },
  {
    id: "room-ai-future",
    title: "Autonomous Agents & Future of Software Engineering",
    topic: "Teknoloji & Yapay Zeka",
    country: "Global",
    language: "English",
    moderatorId: "user-ai-1",
    moderatorHandle: "CyberNomad #42",
    maxSpeakers: 6,
    activeSpeakersCount: 3,
    listenersCount: 45,
    isLive: true,
    createdAt: 1732100000000,
  },
];

const initialComments: TalkOnComment[] = [
  {
    id: "c-1",
    roomId: "room-tr-gundem",
    userId: "00000000-0000-4000-8000-000000000002",
    userHandle: "GeceBaykuşu #14",
    avatarSeed: "GeceBaykusu",
    text: "Yapay zeka araçlarının hızlı yayılmasıyla birlikte geliştirme süreleri inanılmaz kısaldı bence.",
    likesCount: 5,
    likedByMe: false,
    createdAt: 1732100000000,
  },
  {
    id: "c-2",
    roomId: "room-tr-gundem",
    userId: "00000000-0000-4000-8000-000000000003",
    userHandle: "MeraklıPusula #88",
    avatarSeed: "MerakliPusula",
    text: "Anonim kalabilmek insanların çok daha dürüst fikir belirtmesini sağlıyor.",
    likesCount: 3,
    likedByMe: true,
    createdAt: 1732100000000,
  },
];

export default function TalkOnApp() {
  const [identities, setIdentities] = useState<TalkOnUser[]>(initialIdentities);
  const [liveKitRoster, setLiveKitRoster] = useState<{
    roomId: string;
    participants: LiveKitParticipantInfo[];
  } | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>("00000000-0000-4000-8000-000000000001");
  const [rooms, setRooms] = useState<TalkOnRoom[]>(isSupabaseConfigured ? [] : initialRooms);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [comments, setComments] = useState<TalkOnComment[]>(isSupabaseConfigured ? [] : initialComments);
  const [invitations, setInvitations] = useState<TalkOnInvitation[]>([]);
  const [showMicCheck, setShowMicCheck] = useState<boolean>(false);
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);

  const shareRoom = async () => {
    const url = new URL(window.location.href);
    if (!activeRoomId) return;
    url.searchParams.set("room", activeRoomId);
    try {
      await navigator.clipboard.writeText(url.toString());
      setShareMessage("Oda bağlantısı kopyalandı.");
    } catch {
      setShareMessage("Oda bağlantısını adres çubuğundan kopyalayabilirsiniz.");
    }
  };

  // Keep the selected room in the address so it can be opened on another device.
  React.useEffect(() => {
    const readRoomFromUrl = () => {
      setActiveRoomId(new URL(window.location.href).searchParams.get("room"));
    };
    const savedIdentity = window.sessionStorage.getItem("talkon-test-identity");
    if (savedIdentity && initialIdentities.some((identity) => identity.id === savedIdentity)) {
      setCurrentUserId(savedIdentity);
    } else if (new URL(window.location.href).searchParams.has("room")) {
      setCurrentUserId(initialIdentities[1].id);
    }
    readRoomFromUrl();
    window.addEventListener("popstate", readRoomFromUrl);
    return () => window.removeEventListener("popstate", readRoomFromUrl);
  }, []);

  const selectRoom = React.useCallback((roomId: string | null) => {
    const url = new URL(window.location.href);
    if (roomId && !window.sessionStorage.getItem("talkon-test-identity")) {
      window.sessionStorage.setItem("talkon-test-identity", initialIdentities[0].id);
    }
    if (roomId) url.searchParams.set("room", roomId);
    else url.searchParams.delete("room");
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
    setActiveRoomId(roomId);
  }, []);

  const handleLiveKitParticipantsChange = React.useCallback(
    (roomId: string, participants: LiveKitParticipantInfo[] | null) => {
      setLiveKitRoster((current) => {
        if (!participants) return current === null ? current : null;
        if (
          current?.roomId === roomId &&
          current.participants.length === participants.length &&
          current.participants.every((existing, index) => {
            const next = participants[index];
            return (
              existing.identity === next.identity &&
              existing.displayName === next.displayName &&
              existing.hasMicrophone === next.hasMicrophone &&
              existing.isOnStage === next.isOnStage &&
              existing.isMuted === next.isMuted &&
              existing.isSpeaking === next.isSpeaking
            );
          })
        ) {
          return current;
        }
        return { roomId, participants };
      });
    },
    []
  );

  const handleActiveSpeakersChange = React.useCallback((speakingHandles: string[]) => {
    setIdentities((previous) => {
      let changed = false;
      const next = previous.map((identity) => {
        const isSpeaking = speakingHandles.includes(identity.handle);
        if (identity.isSpeaking === isSpeaking) return identity;
        changed = true;
        return { ...identity, isSpeaking };
      });
      return changed ? next : previous;
    });
  }, []);

  // Active current user
  const currentUser = identities.find((u) => u.id === currentUserId) || identities[0];
  const activeRoom = rooms.find((r) => r.id === activeRoomId) || null;
  const isModerator = activeRoom ? activeRoom.moderatorId === currentUser.id : false;
  const isOnStage = currentUser.speakerState === "live_speaker";
  const handleRoomEnded = React.useCallback((roomId: string) => {
    setRooms((prev) => prev.map((room) => room.id === roomId ? { ...room, isLive: false } : room));
    if (activeRoomId === roomId) {
      selectRoom(null);
      setLiveKitRoster(null);
      setShowMicCheck(false);
      setIdentities((prev) => prev.map((u) => ({ ...u, speakerState: "idle", isMuted: true })));
      setSyncError("Oda moderatör tarafından sonlandırıldı.");
    }
  }, [activeRoomId, selectRoom]);
  const { members: roomStagePresence, sendControl } = useRoomStagePresence(
    activeRoomId, currentUser.handle, isOnStage, (control) => {
      if (control.action === "end" && activeRoomId) { handleRoomEnded(activeRoomId); return; }
      if (control.target !== currentUser.handle) return;
      if (control.action === "mute" || control.action === "demote") {
        setIdentities((prev) => prev.map((u) => u.id === currentUser.id
          ? { ...u, isMuted: true, ...(control.action === "demote" ? { role: "listener" as const, speakerState: "idle" as const } : {}) }
          : u));
      }
    }
  );

  // Filter comments for active room
  const activeRoomComments = comments.filter((c) => c.roomId === activeRoomId);

  // Use the actual LiveKit room roster whenever the live room is configured.
  // Seeded identities remain the simulation fallback.
  const connectedRoomParticipants =
    liveKitRoster?.roomId === activeRoomId ? liveKitRoster.participants : null;
  const uniqueParticipants = connectedRoomParticipants
    ? Array.from(connectedRoomParticipants.reduce((byName, participant) => {
        const previous = byName.get(participant.displayName);
        if (!previous || (previous.isMuted && !participant.isMuted)) {
          byName.set(participant.displayName, participant);
        }
        return byName;
      }, new Map<string, LiveKitParticipantInfo>()).values())
    : null;
  const roomIdentities: TalkOnUser[] = uniqueParticipants
    ? uniqueParticipants.map((participant): TalkOnUser => {
        const knownIdentity = identities.find(
          (identity) => identity.handle === participant.displayName
        );
        const isRoomModerator = participant.displayName === activeRoom?.moderatorHandle;
        const isOnStage = isRoomModerator || (roomStagePresence[participant.displayName] ?? participant.isOnStage);

        return {
          id: knownIdentity?.id ?? participant.identity,
          handle: participant.displayName,
          avatarSeed: knownIdentity?.avatarSeed ?? participant.displayName,
          role: isRoomModerator ? "moderator" : isOnStage ? "speaker" : "listener",
          isAnonymous: knownIdentity?.isAnonymous ?? true,
          speakerState: isOnStage ? "live_speaker" : "idle",
          isMuted: !participant.hasMicrophone || participant.isMuted,
          isSpeaking: participant.isSpeaking,
        };
      })
    : identities;
  const speakers = roomIdentities.filter((u) => u.speakerState === "live_speaker");
  const listeners = roomIdentities.filter((u) => u.speakerState !== "live_speaker");

  // Check if current user has a pending invitation
  const activeInvitation = invitations.find(
    (inv) => inv.userId === currentUser.id && inv.roomId === activeRoomId && inv.status === "pending"
  );

  // Load live rooms from Supabase on mount
  React.useEffect(() => {
    async function loadInitialRooms() {
      const dbRooms = await fetchRoomsFromDb();
      if (dbRooms.length > 0) setRooms((prev) => {
        const ids = new Set(dbRooms.map((room) => room.id));
        return [...prev.filter((room) => !ids.has(room.id)), ...dbRooms];
      });
    }
    loadInitialRooms();
  }, []);

  // Load room comments when entering a room
  React.useEffect(() => {
    if (!activeRoomId) return;
    async function loadRoomComments() {
      const dbComments = await fetchCommentsFromDb(activeRoomId as string);
      if (dbComments && dbComments.length > 0) {
        setComments((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          const newUnique = dbComments.filter((c) => !existingIds.has(c.id));
          return [...newUnique, ...prev];
        });
      }
    }
    loadRoomComments();
  }, [activeRoomId]);

  // Real-time synchronization via Supabase
  useTalkOnRealtime(activeRoomId, {
    onRoomEnded: handleRoomEnded,
    onNewRoom: (newRoom) => {
      setRooms((prev) => {
        if (prev.some((r) => r.id === newRoom.id)) return prev;
        return [newRoom, ...prev];
      });
    },
    onNewComment: (newComment) => {
      setComments((prev) => {
        if (prev.some((c) => c.id === newComment.id)) return prev;
        return [newComment, ...prev];
      });
    },
    onNewInvitation: (newInv) => {
      setInvitations((prev) => [
        ...prev.filter((i) => i.id !== newInv.id),
        newInv,
      ]);
      if (newInv.userId === currentUser.id && newInv.status === "pending") {
        setIdentities((prev) =>
          prev.map((u) =>
            u.id === currentUser.id ? { ...u, speakerState: "invited" } : u
          )
        );
      }
    },
  });

  // Switch identity (A/B testing)
  const handleSwitchIdentity = (newUser: TalkOnUser) => {
    setCurrentUserId(newUser.id);
    window.sessionStorage.setItem("talkon-test-identity", newUser.id);
  };

  // Create a new room
  const handleCreateRoom = async (roomData: Omit<TalkOnRoom, "id" | "moderatorId" | "moderatorHandle" | "activeSpeakersCount" | "listenersCount" | "isLive" | "createdAt">) => {
    const tempId = isSupabaseConfigured ? crypto.randomUUID() : `room-${Date.now()}`;
    const newRoom: TalkOnRoom = {
      ...roomData,
      id: tempId,
      moderatorId: currentUser.id,
      moderatorHandle: currentUser.handle,
      activeSpeakersCount: 1,
      listenersCount: 1,
      isLive: true,
      createdAt: Date.now(),
    };

    if (isSupabaseConfigured) {
      const profileSaved = await ensureProfile(currentUser.id, currentUser.handle, currentUser.avatarSeed);
      const roomSaved = profileSaved && await persistRoom(newRoom);
      if (!roomSaved) {
        setSyncError("Oda kaydedilemedi. Lütfen tekrar deneyin.");
        return;
      }
    }
    setSyncError(null);
    setRooms((prev) => prev.some((room) => room.id === tempId) ? prev : [newRoom, ...prev]);
    selectRoom(tempId);
    setShowCreateModal(false);

    // Set user as live speaker moderator
    setIdentities((prev) =>
      prev.map((u) =>
        u.id === currentUser.id
          ? { ...u, role: "moderator", speakerState: "live_speaker", isMuted: false }
          : u
      )
    );

  };

  // Add a new comment (Strictly max 15 words)
  const handleSendComment = async (text: string) => {
    if (!activeRoomId || countWords(text) > 15 || !text.trim()) return;

    const newComment: TalkOnComment = {
      id: isSupabaseConfigured ? crypto.randomUUID() : `c-${Date.now()}`,
      roomId: activeRoomId,
      userId: currentUser.id,
      userHandle: currentUser.handle,
      avatarSeed: currentUser.avatarSeed,
      text: text.trim(),
      likesCount: 0,
      likedByMe: false,
      createdAt: Date.now(),
    };

    if (isSupabaseConfigured) {
      const profileSaved = await ensureProfile(currentUser.id, currentUser.handle, currentUser.avatarSeed);
      if (!profileSaved || !await persistComment(newComment)) {
        setSyncError("Yorum gönderilemedi. Lütfen tekrar deneyin.");
        return;
      }
    }
    setSyncError(null);
    setComments((prev) => prev.some((c) => c.id === newComment.id) ? prev : [newComment, ...prev]);
  };

  // Toggle comment like (+1 / -1)
  const handleLikeComment = (commentId: string) => {
    setComments((prev) =>
      prev.map((c) => {
        if (c.id !== commentId) return c;
        const nextLiked = !c.likedByMe;
        return {
          ...c,
          likedByMe: nextLiked,
          likesCount: nextLiked ? c.likesCount + 1 : Math.max(0, c.likesCount - 1),
        };
      })
    );
  };

  // Moderator invites user to speak (Comment-to-Invite mechanic)
  const handleInviteUser = (targetUserId: string, targetUserHandle: string) => {
    if (!isModerator || !activeRoomId || targetUserId === currentUser.id) return;

    const newInvitation: TalkOnInvitation = {
      id: `inv-${Date.now()}`,
      roomId: activeRoomId,
      userId: targetUserId,
      fromModeratorId: currentUser.id,
      status: "pending",
      createdAt: Date.now(),
    };

    persistInvitation(newInvitation);
    setInvitations((prev) => [...prev.filter((i) => i.userId !== targetUserId), newInvitation]);

    setIdentities((prev) =>
      prev.map((u) => (u.id === targetUserId ? { ...u, speakerState: "invited" } : u))
    );
  };

  // Listener accepts invitation -> Opens Mic Check (CRITICAL INVARIANT: ACCEPTED != LIVE SPEAKER)
  const handleAcceptInvite = () => {
    if (!activeInvitation) return;

    setInvitations((prev) =>
      prev.map((inv) => (inv.id === activeInvitation.id ? { ...inv, status: "accepted" } : inv))
    );

    setIdentities((prev) =>
      prev.map((u) =>
        u.id === currentUser.id ? { ...u, speakerState: "mic_check" } : u
      )
    );

    setShowMicCheck(true);
  };

  // Listener rejects invitation
  const handleRejectInvite = () => {
    if (!activeInvitation) return;

    setInvitations((prev) =>
      prev.map((inv) => (inv.id === activeInvitation.id ? { ...inv, status: "rejected" } : inv))
    );

    setIdentities((prev) =>
      prev.map((u) => (u.id === currentUser.id ? { ...u, speakerState: "idle" } : u))
    );
  };

  // User completes mic check and presses "Hazırım" -> Transitions to Live Speaker on stage!
  const handleMicReady = () => {
    setShowMicCheck(false);

    setIdentities((prev) =>
      prev.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              role: "speaker",
              speakerState: "live_speaker",
              isMuted: false,
              isSpeaking: false,
            }
          : u
      )
    );
  };

  // Toggle Mute / Unmute
  const handleToggleMute = () => {
    setIdentities((prev) =>
      prev.map((u) =>
        u.id === currentUser.id ? { ...u, isMuted: !u.isMuted } : u
      )
    );
  };

  const moderateSpeaker = async (action: "mute" | "demote", handle: string) => {
    if (!isModerator || handle === currentUser.handle) return;
    if (!await sendControl({ action, target: handle })) {
      setSyncError("Moderasyon işlemi gönderilemedi. Tekrar deneyin.");
    }
  };

  const handleEndRoom = async () => {
    if (!isModerator || !activeRoomId || !window.confirm("Oda sonlandırılsın mı? Herkes odadan çıkarılacak.")) return;
    if (isSupabaseConfigured && !await endRoom(activeRoomId)) {
      setSyncError("Oda sonlandırılamadı. Tekrar deneyin.");
      return;
    }
    await sendControl({ action: "end" });
    handleRoomEnded(activeRoomId);
  };

  // Leave room and return to Discovery Feed
  const handleLeaveRoom = () => {
    selectRoom(null);
    setLiveKitRoster(null);
  };

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans selection:bg-purple-500 selection:text-white">
      {syncError && (
        <div role="alert" className="px-4 py-2 bg-rose-950 text-rose-200 text-sm">
          {syncError} <button className="underline" onClick={() => setSyncError(null)}>Kapat</button>
        </div>
      )}
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-neutral-950/80 backdrop-blur-lg border-b border-neutral-800/80 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {activeRoom ? (
            <button
              onClick={handleLeaveRoom}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-purple-500/50 text-xs font-medium text-neutral-200 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-purple-400" />
              <span>Odalara Dön</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center shadow-md shadow-purple-900/40">
                <Radio className="w-4 h-4 text-white" />
              </div>
              <div>
                <h1 className="text-base font-extrabold tracking-tight bg-gradient-to-r from-white via-neutral-200 to-neutral-400 bg-clip-text text-transparent">
                  TalkOn
                </h1>
                <span className="text-[10px] text-purple-400 block -mt-1 font-medium">
                  Live Social Audio
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Identity Switcher & Info */}
        <div className="flex items-center gap-2 sm:gap-3">
          {activeRoom && (
            <button onClick={shareRoom} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-200">
              <Share2 className="w-4 h-4" /> Paylaş
            </button>
          )}
          <button
            onClick={() => setShowGuideModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-purple-500/50 text-xs text-neutral-300 transition-colors"
            title="Sıfırdan Mimari & Text-to-Live Rehberi"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">Text-to-Live Rehberi</span>
          </button>

          <IdentitySwitcher
            currentUser={currentUser}
            identities={identities}
            onSwitchIdentity={handleSwitchIdentity}
          />
        </div>
      </header>
      {shareMessage && (
        <div role="status" className="px-4 py-2 text-sm text-purple-200 bg-neutral-900">
          {shareMessage} <button className="underline" onClick={() => setShareMessage(null)}>Kapat</button>
        </div>
      )}

      {/* Main Content Area */}
      {!activeRoom ? (
        /* HOMEPAGE: DISCOVERY FEED */
        <DiscoveryFeed
          rooms={rooms}
          onSelectRoom={selectRoom}
          onOpenCreateModal={() => setShowCreateModal(true)}
          currentUser={currentUser}
        />
      ) : (
        /* INSIDE ROOM: STAGE + 15-WORD STREAM + CONTROLS */
        <div className="flex-1 max-w-4xl w-full mx-auto p-3 sm:p-5 flex flex-col md:grid md:grid-cols-12 gap-4 pb-24 md:pb-5">
          {/* Left Column: Room Stage & Podium */}
          <section className="md:col-span-7 flex flex-col gap-3">
            {/* LiveKit Real-Time WebRTC Audio Engine (M10) */}
            <LiveKitAudioSession
              roomId={activeRoom.id}
              username={currentUser.handle}
              isOnStage={isOnStage}
              isMuted={currentUser.isMuted}
              onParticipantsChange={handleLiveKitParticipantsChange}
              onActiveSpeakersChange={handleActiveSpeakersChange}
            />

            <RoomStage
              room={activeRoom}
              speakers={speakers}
              listeners={listeners}
              moderatorHandle={isModerator ? currentUser.handle : undefined}
              onModerate={moderateSpeaker}
              onEndRoom={isModerator ? handleEndRoom : undefined}
            />

            {/* Quick Explanation for TalkOn Philosophy */}
            <div className="p-3.5 rounded-2xl bg-neutral-900/30 border border-neutral-800/60 text-xs text-neutral-400 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-neutral-200">TalkOn Konuşma Felsefesi (Comment-to-Invite)</p>
                <p className="mt-0.5 text-neutral-400 leading-relaxed">
                  Dinleyicilerde klasik el kaldırma yoktur. Dinleyici en fazla 15 kelimelik kısa bir fikir yazar. Moderatör beğendiği yorumun sahibini sahneye davet eder.
                </p>
              </div>
            </div>
          </section>

          {/* Right Column: 15-Word Comment Stream */}
          <section className="md:col-span-5 flex flex-col bg-neutral-900/40 rounded-2xl border border-neutral-800 overflow-hidden min-h-[380px] md:min-h-[500px]">
            <CommentStream
              comments={activeRoomComments}
              currentUserId={currentUser.id}
              isModerator={isModerator}
              onLikeComment={handleLikeComment}
              onInviteUser={handleInviteUser}
            />
          </section>
        </div>
      )}

      {/* Fixed Bottom Controls (Only visible when inside a room) */}
      {activeRoom && (
        <div className="fixed bottom-0 left-0 right-0 z-20">
          <ControlsBar
            isOnStage={isOnStage}
            isMuted={currentUser.isMuted}
            onToggleMute={handleToggleMute}
            onSendComment={handleSendComment}
            onLeaveRoom={handleLeaveRoom}
          />
        </div>
      )}

      {/* Pending Invitation Banner */}
      {activeInvitation && activeRoom && (
        <InvitationBanner
          moderatorHandle={activeRoom.moderatorHandle}
          onAccept={handleAcceptInvite}
          onReject={handleRejectInvite}
        />
      )}

      {/* Mic Check & PreJoin Modal */}
      <MicCheckModal
        isOpen={showMicCheck}
        onReady={handleMicReady}
        onCancel={() => {
          setShowMicCheck(false);
          setIdentities((prev) =>
            prev.map((u) => (u.id === currentUser.id ? { ...u, speakerState: "idle" } : u))
          );
        }}
      />

      {/* Create Room Modal */}
      <CreateRoomModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreateRoom={handleCreateRoom}
      />

      {/* Text-to-Live & Architecture Modal */}
      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-lg w-full p-6 text-white shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold flex items-center gap-2 mb-3">
              <Sparkles className="w-5 h-5 text-purple-400" />
              TalkOn: Sıfırdan Mimari & Text-to-Live
            </h3>

            <div className="space-y-4 text-xs text-neutral-300">
              <div className="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800">
                <h4 className="font-semibold text-white mb-1">🚀 100% Ücretsiz Servisler:</h4>
                <ul className="space-y-1.5 list-disc list-inside text-neutral-300">
                  <li><strong className="text-purple-300">Frontend:</strong> Next.js 15 (Turbopack + Tailwind v4)</li>
                  <li><strong className="text-purple-300">Veritabanı & State:</strong> Supabase Free Tier (PostgreSQL + Realtime)</li>
                  <li><strong className="text-purple-300">Canlı Ses (M10):</strong> LiveKit Cloud (10.000 dk/ay ücretsiz)</li>
                  <li><strong className="text-purple-300">Hosting & CI/CD:</strong> Vercel + GitHub (Otomatik 30 sn canlı)</li>
                </ul>
              </div>

              <div className="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800">
                <h4 className="font-semibold text-white mb-1">💬 Text-to-Live Nasıl Çalışır?</h4>
                <p className="leading-relaxed">
                  Siz sadece sohbete Türkçe olarak ne istediğinizi yazarsınız (örn: <em>&quot;Ana sayfaya konu filtreleri ekle&quot;</em>). Antigravity kodu yazar, derler ve GitHub&apos;a pushlar. Vercel 30 saniye içinde yeni versiyonu canlıya basar!
                </p>
              </div>

              <div className="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800">
                <h4 className="font-semibold text-white mb-1">🧪 A/B Testi Nasıl Yapılır?</h4>
                <p className="leading-relaxed">
                  Sağ üstteki <strong>Moderatör / Dinleyici</strong> butonlarıyla rolleri anında değiştirebilirsiniz. Moderatör olarak yorumdan davet gönderip, dinleyiciye geçerek gerçek mikrofon testini deneyimleyebilirsiniz.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowGuideModal(false)}
              className="mt-6 w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 font-semibold text-xs transition-colors"
            >
              Anladım, Kapat
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
