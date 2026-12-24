import React, { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchUserBuddies,
  searchBuddies,
  sendBuddyRequest,
  respondBuddyRequest,
  removeBuddy,
  sendStudyCheer,
  fetchSameCollegeStudents,
  type Buddy,
  type LeaderboardEntry,
} from "@/lib/library";
import { fetchProfile } from "@/lib/profile";
import { useLibraryTimer } from "@/contexts/LibraryTimerContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Search,
  UserPlus,
  Check,
  X,
  Coffee,
  Flame,
  Dumbbell,
  Radio,
  BookOpen,
  UserCheck,
  Trash2,
  Users,
  GraduationCap,
  Sparkles,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { UserAvatar } from "@/components/common/UserAvatar";
import { subjectLabel } from "@/lib/subjects";

interface StudyBuddiesTabProps {
  currentUserId: string;
}

export function StudyBuddiesTab({ currentUserId }: StudyBuddiesTabProps) {
  const qc = useQueryClient();
  const { isUserOnline } = useLibraryTimer();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<LeaderboardEntry[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Unfriend dialog state
  const [unfriendTarget, setUnfriendTarget] = useState<{ id: string; name: string } | null>(null);

  // Current user's profile for college & batch recommendations
  const { data: currentProfile } = useQuery({
    queryKey: ["profile", currentUserId],
    queryFn: () => fetchProfile(currentUserId),
    enabled: !!currentUserId,
  });

  // Debounce search input for live autocomplete
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Close autocomplete on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Live autocomplete query
  useEffect(() => {
    if (debouncedQuery.length < 2) {
      setSearchResults([]);
      setIsDropdownOpen(false);
      return;
    }

    let isMounted = true;
    setIsSearching(true);
    searchBuddies(debouncedQuery)
      .then((results) => {
        if (isMounted) {
          setSearchResults(results);
          setIsDropdownOpen(true);
        }
      })
      .catch((err) => {
        console.error("Autocomplete search error:", err);
      })
      .finally(() => {
        if (isMounted) setIsSearching(false);
      });

    return () => {
      isMounted = false;
    };
  }, [debouncedQuery]);

  // Query: User's buddies
  const { data: buddies = [], isLoading } = useQuery({
    queryKey: ["study_buddies", currentUserId],
    queryFn: () => fetchUserBuddies(currentUserId),
    enabled: !!currentUserId,
  });

  // Query: Suggested friends from same medical college prioritized by same batch/year
  const { data: collegeSuggestions = [], isLoading: isLoadingSuggestions } = useQuery({
    queryKey: ["college_friends_suggestions", currentUserId, currentProfile?.college, currentProfile?.study_year],
    queryFn: () =>
      currentProfile?.college
        ? fetchSameCollegeStudents(currentUserId, currentProfile.college, currentProfile?.study_year)
        : Promise.resolve([]),
    enabled: !!currentUserId && !!currentProfile?.college,
  });

  // Split buddies into active vs pending
  const activeBuddies = buddies.filter((b) => b.status === "accepted");
  const pendingReceived = buddies.filter(
    (b) => b.status === "pending" && b.recipient_id === currentUserId
  );
  const pendingSent = buddies.filter(
    (b) => b.status === "pending" && b.requester_id === currentUserId
  );

  // Mutation: Send friend request
  const addBuddyMutation = useMutation({
    mutationFn: (recipientId: string) => sendBuddyRequest(recipientId),
    onSuccess: () => {
      toast.success("Friend request sent!");
      void qc.invalidateQueries({ queryKey: ["study_buddies"] });
      void qc.invalidateQueries({ queryKey: ["college_friends_suggestions"] });
      setIsDropdownOpen(false);
      setSearchQuery("");
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to send friend request");
    },
  });

  // Mutation: Accept/Decline friend request
  const respondMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "accepted" | "declined" }) =>
      respondBuddyRequest(id, status),
    onSuccess: (_, vars) => {
      toast.success(vars.status === "accepted" ? "Friend accepted!" : "Request declined");
      void qc.invalidateQueries({ queryKey: ["study_buddies"] });
      void qc.invalidateQueries({ queryKey: ["user_notifications"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to respond");
    },
  });

  // Mutation: Remove friend (Unfriend)
  const removeMutation = useMutation({
    mutationFn: (buddyId: string) => removeBuddy(buddyId),
    onSuccess: () => {
      toast.success("Friend removed");
      setUnfriendTarget(null);
      void qc.invalidateQueries({ queryKey: ["study_buddies"] });
      void qc.invalidateQueries({ queryKey: ["college_friends_suggestions"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to remove friend");
    },
  });

  // Mutation: Send silent cheer
  const cheerMutation = useMutation({
    mutationFn: ({ recipientId, cheer }: { recipientId: string; cheer: string }) =>
      sendStudyCheer(recipientId, cheer),
    onSuccess: () => {
      toast.success("Cheer sent! ⚡");
    },
    onError: () => {
      toast.error("Failed to send cheer");
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <h3 className="font-display font-bold text-xl text-accent flex items-center gap-2">
            <Users className="h-5 w-5" /> My Friends
          </h3>
          <p className="text-xs text-foreground/70">
            Connect with batchmates, hold each other accountable, and track live focus sessions.
          </p>
        </div>
      </div>

      {/* Live Autocomplete Search Bar */}
      <div className="relative" ref={dropdownRef}>
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground/40" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => {
              if (searchResults.length > 0) setIsDropdownOpen(true);
            }}
            placeholder="Search students by @handle, name, or medical college..."
            className="pl-10 pr-10 h-10 text-xs bg-background border-border text-foreground placeholder:text-foreground/40 rounded-xl focus:border-accent"
          />
          {isSearching && (
            <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-accent border-t-transparent animate-spin block" />
            </div>
          )}
        </div>

        {/* Live Autocomplete Dropdown */}
        {isDropdownOpen && searchResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1.5 z-40 max-h-72 overflow-y-auto rounded-xl border border-border bg-background shadow-2xl divide-y divide-border">
            {searchResults.map((user) => {
              const targetId = user.user_id;
              const isSelf = targetId === currentUserId;
              const isAlreadyBuddy = buddies.some(
                (b) =>
                  (b.requester_id === targetId || b.recipient_id === targetId) &&
                  b.status === "accepted"
              );
              const isPending = buddies.some(
                (b) =>
                  (b.requester_id === targetId || b.recipient_id === targetId) &&
                  b.status === "pending"
              );

              return (
                <div
                  key={targetId}
                  className="flex items-center justify-between gap-3 p-3 hover:bg-secondary/60 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar src={user.avatar_url} name={user.full_name} size={36} />
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-foreground truncate">
                        {user.full_name || "Doctor"}
                      </p>
                      {user.handle && (
                        <p className="font-mono text-[11px] text-accent truncate">
                          @{user.handle}
                        </p>
                      )}
                      <p className="text-[10px] text-foreground/60 truncate">
                        {user.college || user.study_year || "NEET-PG Aspirant"}
                      </p>
                    </div>
                  </div>

                  {!isSelf && (
                    <div className="shrink-0">
                      {isAlreadyBuddy ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                          <Check className="h-3 w-3" /> Friend ✓
                        </span>
                      ) : isPending ? (
                        <span className="text-[11px] font-medium text-foreground/60 bg-secondary px-2 py-0.5 rounded-full">
                          Pending
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          disabled={addBuddyMutation.isPending}
                          onClick={() => addBuddyMutation.mutate(targetId)}
                          className="h-7 text-xs font-semibold text-accent border border-accent/30 bg-accent/10 hover:bg-accent/20 px-2.5 shadow-sm"
                        >
                          <UserPlus className="mr-1 h-3 w-3 text-accent" /> Add Friend
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pending Friend Requests (Received) */}
      {pendingReceived.length > 0 && (
        <div className="rounded-2xl border border-accent/40 bg-accent/5 p-4 space-y-3">
          <h4 className="font-display font-semibold text-xs text-accent uppercase tracking-wider flex items-center gap-1.5">
            <UserPlus className="h-3.5 w-3.5" /> Pending Friend Requests ({pendingReceived.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {pendingReceived.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-background border border-border p-3 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <UserAvatar
                    src={req.other_user?.avatar_url}
                    name={req.other_user?.full_name}
                    size={36}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground truncate">
                      {req.other_user?.full_name || "Doctor"}
                    </p>
                    {req.other_user?.handle && (
                      <p className="font-mono text-[11px] text-accent truncate">
                        @{req.other_user?.handle}
                      </p>
                    )}
                    <p className="text-[10px] text-foreground/60 truncate">
                      {req.other_user?.college || "Medical Aspirant"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    className="h-7 px-2.5 bg-accent text-accent-foreground font-bold hover:bg-accent/90"
                    onClick={() => respondMutation.mutate({ id: req.id, status: "accepted" })}
                    disabled={respondMutation.isPending}
                  >
                    <Check className="h-3 w-3 mr-1" /> Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-foreground/60 hover:text-destructive"
                    onClick={() => respondMutation.mutate({ id: req.id, status: "declined" })}
                    disabled={respondMutation.isPending}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 1. Active Friends Section (Displayed at the top of friends content) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h4 className="font-display font-semibold text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <UserCheck className="h-3.5 w-3.5 text-accent" /> Active Friends ({activeBuddies.length})
          </h4>
        </div>

        {isLoading ? (
          <div className="text-center py-10 text-xs text-foreground/60">Loading friends...</div>
        ) : activeBuddies.length === 0 ? (
          <div className="text-center py-12 rounded-2xl border border-dashed border-border bg-card/70 p-6 space-y-2">
            <Users className="h-8 w-8 text-accent/60 mx-auto" />
            <h5 className="font-display font-semibold text-sm text-foreground">No friends yet</h5>
            <p className="text-xs text-foreground/70 max-w-sm mx-auto">
              Search by handle or college above to connect with fellow NEET-PG aspirants, track each other's focus hours, and send silent cheers.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeBuddies.map((buddy) => {
              const u = buddy.other_user;
              const isStudyingNow = !!u?.is_actively_studying;
              const hasAppOpen = u?.id ? isUserOnline(u.id) : false;
              const isOnline = isStudyingNow || hasAppOpen;
              const visibleHours = u?.today_focus_hours ?? 0;

              return (
                <div
                  key={buddy.id}
                  className="rounded-xl border border-border bg-background p-3.5 shadow-sm space-y-3 transition-all hover:border-accent/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative">
                        <UserAvatar src={u?.avatar_url} name={u?.full_name} size={40} />
                        {isStudyingNow ? (
                          <span
                            className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 border-2 border-background animate-pulse"
                            title="Studying now"
                          />
                        ) : isOnline ? (
                          <span
                            className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-400 border-2 border-background"
                            title="Online"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-xs text-foreground truncate">{u?.full_name || "Doctor"}</p>
                          {isOnline ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              Online
                            </span>
                          ) : (
                            <span className="text-[10px] text-foreground/40">Offline</span>
                          )}
                        </div>
                        {u?.handle && <p className="font-mono text-[11px] text-accent">@{u.handle}</p>}
                        <p className="text-[11px] text-foreground/60 truncate">{u?.college || "MBBS"}</p>
                      </div>
                    </div>

                    {/* Unfriend Button with Confirmation Dialog */}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-foreground/50 hover:text-destructive hover:bg-secondary shrink-0"
                      onClick={() =>
                        setUnfriendTarget({
                          id: buddy.id,
                          name: u?.full_name || "this friend",
                        })
                      }
                      title="Unfriend"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Unfriend
                    </Button>
                  </div>

                  {/* Status & Live Study Presence */}
                  <div className="space-y-1.5 pt-1 border-t border-border text-xs">
                    {u?.todays_mood && (
                      <p className="text-[11px] text-foreground/80 italic">"{u.todays_mood}"</p>
                    )}

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-foreground/60">Today's Focus:</span>
                      <span className="font-mono font-medium text-accent">
                        {visibleHours > 0 ? `${visibleHours.toFixed(1)} hrs` : "Hidden or 0h"}
                      </span>
                    </div>

                    {isStudyingNow ? (
                      <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 text-emerald-600 dark:text-emerald-400">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Radio className="h-3 w-3 animate-pulse" />
                          Studying {subjectLabel(u?.active_subject || "Focus")}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => cheerMutation.mutate({ recipientId: u.id, cheer: "coffee" })}
                            className="p-1 hover:bg-emerald-500/20 rounded"
                            title="Send coffee cheer"
                          >
                            <Coffee className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => cheerMutation.mutate({ recipientId: u.id, cheer: "fire" })}
                            className="p-1 hover:bg-emerald-500/20 rounded"
                            title="Send locked-in fire"
                          >
                            <Flame className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => cheerMutation.mutate({ recipientId: u.id, cheer: "muscle" })}
                            className="p-1 hover:bg-emerald-500/20 rounded"
                            title="Send strength cheer"
                          >
                            <Dumbbell className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ) : isOnline ? (
                      <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium bg-emerald-500/5 px-2.5 py-1.5 rounded-lg border border-emerald-500/20">
                        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse inline-block" />
                        <span>Online (app open) • Not studying right now</span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-foreground/50 italic">
                        Offline / not studying right now
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Suggestions Section (Below Active Friends, capped to 5, prioritized by batch) */}
      {currentProfile?.college && collegeSuggestions.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display font-semibold text-xs text-accent uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" /> Suggestions
            </h4>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {collegeSuggestions.slice(0, 5).map((peer, k) => (
              <div
                key={peer.user_id}
                style={{ animationDelay: `${k * 70}ms` }}
                className="group flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-border bg-secondary/40 p-3 text-center transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 fill-mode-both hover:-translate-y-0.5 hover:border-accent/40 hover:bg-secondary/70 hover:shadow-md"
              >
                <span className="rounded-full ring-2 ring-accent/25 ring-offset-2 ring-offset-card transition-transform duration-300 group-hover:scale-105">
                  <UserAvatar src={peer.avatar_url} name={peer.full_name} size={44} />
                </span>
                <div className="w-full min-w-0">
                  <p
                    className="line-clamp-2 break-words text-sm font-semibold leading-tight text-foreground"
                    title={peer.full_name || "Batchmate"}
                  >
                    {peer.full_name || "Batchmate"}
                  </p>
                  {peer.handle && (
                    <p className="mt-0.5 truncate font-mono text-[10px] text-accent">@{peer.handle}</p>
                  )}
                  <p className="truncate text-[10px] text-foreground/60">{peer.study_year || "MBBS"}</p>
                </div>
                <Button
                  size="sm"
                  disabled={addBuddyMutation.isPending}
                  onClick={() => addBuddyMutation.mutate(peer.user_id)}
                  className="mt-auto h-8 w-full border border-accent/30 bg-accent/10 px-2 text-[11px] font-semibold text-accent shadow-sm hover:bg-accent/20"
                >
                  <UserPlus className="mr-1 h-3.5 w-3.5 text-accent" /> Add friend
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Outgoing Pending Requests */}
      {pendingSent.length > 0 && (
        <div className="pt-2">
          <p className="text-[11px] font-mono text-foreground/50 uppercase tracking-wider mb-2">
            Outgoing Requests ({pendingSent.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {pendingSent.map((req) => (
              <span
                key={req.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary/70 border border-border px-3 py-1 text-xs text-foreground"
              >
                <UserAvatar src={req.other_user?.avatar_url} name={req.other_user?.full_name} size={18} />
                <span>{req.other_user?.full_name || "Doctor"}</span>
                <span className="text-[10px] text-accent">(Pending)</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Unfriend Confirmation Dialog */}
      <AlertDialog
        open={!!unfriendTarget}
        onOpenChange={(open) => {
          if (!open) setUnfriendTarget(null);
        }}
      >
        <AlertDialogContent className="bg-background border border-border text-foreground max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-accent font-display text-lg">
              Unfriend {unfriendTarget?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-foreground/70">
              Are you sure you want to remove {unfriendTarget?.name} from your Friends? You can always send them a request again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="bg-secondary text-foreground border-border hover:bg-accent/15">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 text-white font-semibold hover:bg-rose-700"
              onClick={() => {
                if (unfriendTarget) {
                  removeMutation.mutate(unfriendTarget.id);
                }
              }}
            >
              Unfriend
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
