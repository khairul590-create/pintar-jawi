import React, { useState } from 'react';
import { Check, Copy, LayoutDashboard, LogIn, LogOut, ShieldCheck, UserPlus, X } from 'lucide-react';
import { CLASS_LIST } from '../data/jawiCurriculum';
import { StudentProfile } from '../types';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeProfile: StudentProfile | null;
  localProfiles: StudentProfile[];
  isGoogleSignedIn: boolean;
  googleEmail?: string | null;
  googleUid?: string | null;
  isAdminUser?: boolean;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onSaveProfile: (nama: string, kelas: string) => Promise<void>;
  onSelectLocalProfile: (profile: StudentProfile) => void;
  onOpenAdminPanel?: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  activeProfile,
  localProfiles,
  isGoogleSignedIn,
  googleEmail,
  googleUid,
  isAdminUser,
  onGoogleLogin,
  onGoogleLogout,
  onSaveProfile,
  onSelectLocalProfile,
  onOpenAdminPanel,
}) => {
  const [nama, setNama] = useState(activeProfile?.nama || '');
  const [kelas, setKelas] = useState(activeProfile?.kelas || CLASS_LIST[0]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setNama(activeProfile?.nama || '');
      setKelas(activeProfile?.kelas || CLASS_LIST[0]);
      setErrorMsg(null);
      setCopiedUid(false);
    }
  }, [isOpen, activeProfile]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNama = nama.trim();
    if (cleanNama.length < 2) {
      setErrorMsg('Sila masukkan nama murid sekurang-kurangnya 2 aksara.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await onSaveProfile(cleanNama, kelas);
      onClose();
    } catch {
      setErrorMsg('Tidak dapat menyimpan profil buat masa ini. Sila cuba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleClick = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onGoogleLogin();
    } catch {
      setErrorMsg('Log masuk Google dibatalkan atau gagal. Sila benarkan tetingkap pop-up pelayar anda.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyUid = async () => {
    if (!googleUid) return;
    try {
      await navigator.clipboard.writeText(googleUid);
      setCopiedUid(true);
      globalThis.setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // Ignore clipboard fallback
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231B15]/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-xl bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFD2B8] bg-[#F4EDE0]/60">
          <div>
            <h2 id="profile-modal-title" className="font-display text-xl font-semibold text-[#231B15]">
              {isAdminUser ? 'Akaun Guru Pentadbir' : 'Log Masuk Google & Profil Murid'}
            </h2>
            <p className="text-xs text-[#6B5B4B] mt-0.5">
              {isAdminUser
                ? 'Akses penuh pemantauan murid dan pengurusan kelas aktif'
                : 'Murid dan guru log masuk menggunakan Google (tiada kata laluan tambahan)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup tetingkap profil"
            className="p-2 rounded-lg text-[#6B5B4B] hover:text-[#231B15] hover:bg-[#E2D5BE]/40 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {/* Primary Google Sign-In Section */}
          <div className="p-4 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-[#231B15]">
                    {isGoogleSignedIn ? 'Akaun Google Disambungkan' : 'Log Masuk dengan Akaun Google'}
                  </p>
                  {isAdminUser && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#145A43]">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Guru Admin
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6B5B4B] mt-1 truncate">
                  {isGoogleSignedIn
                    ? `${googleEmail || 'Pengguna Google'} · Segerak aktif dengan projek pintar-jawi`
                    : 'Murid & guru disyorkan log masuk Google untuk segerak markah kuiz ke Panel Guru.'}
                </p>
              </div>
              {isGoogleSignedIn ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onGoogleLogout()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-xs font-semibold text-[#231B15] hover:bg-[#F4EDE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Log Keluar
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleClick()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  Log Masuk Google
                </button>
              )}
            </div>

            {isGoogleSignedIn && googleUid && (
              <div className="pt-2.5 border-t border-[#DFD2B8]/70 flex items-center justify-between gap-2 text-[11px] text-[#6B5B4B]">
                <span className="truncate">
                  UID Pengguna: <code className="font-mono text-[#231B15]">{googleUid}</code>
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyUid()}
                  className="inline-flex items-center gap-1 text-[#145A43] font-semibold hover:underline shrink-0 cursor-pointer"
                >
                  {copiedUid ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUid ? 'Disalin' : 'Salin UID'}
                </button>
              </div>
            )}
          </div>

          {/* Admin Quick Jump when Admin is signed in */}
          {isAdminUser ? (
            <div className="p-5 rounded-xl bg-[#145A43]/8 border border-[#145A43]/25 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#145A43]">
                  Mod Pentadbir & Guru Aktif
                </h3>
                <p className="text-xs text-[#231B15] leading-relaxed">
                  Anda telah disahkan sebagai Guru Admin. Buka Panel Kawalan Admin untuk melihat senarai murid yang masuk, markah kuiz, kemajuan modul, topik yang belum dikuasai, dan menghantar tugasan kelas.
                </p>
              </div>
              {onOpenAdminPanel && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenAdminPanel();
                    onClose();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#145A43] text-white text-sm font-semibold hover:bg-[#0E4432] transition-colors cursor-pointer"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Buka Panel Kawalan Admin Sekarang
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Passwordless Name & Class Form for Students */}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#231B15]">
                    {isGoogleSignedIn
                      ? 'Kemaskini Nama & Kelas Murid'
                      : 'Atau Terus Dengan Profil Nama & Kelas (Peranti Sahaja)'}
                  </h3>
                  <span className="text-xs text-[#6B5B4B]">Tanpa kata laluan</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="murid-nama" className="block text-xs font-medium text-[#6B5B4B] mb-1.5">
                      Nama Penuh Murid
                    </label>
                    <input
                      id="murid-nama"
                      type="text"
                      maxLength={80}
                      value={nama}
                      onChange={(e) => setNama(e.target.value)}
                      placeholder="Contoh: Muhammad Amir"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-sm text-[#231B15] focus:outline-none focus:ring-2 focus:ring-[#145A43]/30 focus:border-[#145A43]"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="murid-kelas" className="block text-xs font-medium text-[#6B5B4B] mb-1.5">
                      Kelas Tahun 4
                    </label>
                    <select
                      id="murid-kelas"
                      value={kelas}
                      onChange={(e) => setKelas(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-sm text-[#231B15] focus:outline-none focus:ring-2 focus:ring-[#145A43]/30 focus:border-[#145A43]"
                    >
                      {CLASS_LIST.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs font-medium text-[#9F2B2B] bg-[#9F2B2B]/8 border border-[#9F2B2B]/20 rounded-lg px-3 py-2">
                    {errorMsg}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-sm font-semibold hover:bg-[#0E4432] transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    {isGoogleSignedIn ? 'Simpan Nama & Kelas' : 'Simpan Profil Peranti'}
                  </button>
                </div>
              </form>

              {/* Existing local class profiles */}
              {!isGoogleSignedIn && localProfiles.length > 0 && (
                <div className="pt-4 border-t border-[#DFD2B8]">
                  <p className="text-xs font-medium text-[#6B5B4B] mb-3">
                    Profil Murid Pada Peranti Ini
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {localProfiles.slice(0, 6).map((p) => {
                      const isActive = activeProfile?.uid === p.uid;
                      return (
                        <button
                          key={p.uid}
                          type="button"
                          onClick={() => {
                            onSelectLocalProfile(p);
                            onClose();
                          }}
                          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#145A43]/8 border-[#145A43] text-[#145A43]'
                              : 'bg-[#FBF7EE] border-[#DFD2B8] text-[#231B15] hover:bg-[#F4EDE0]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{p.nama}</p>
                            <p className="text-xs text-[#6B5B4B]">
                              {p.kelas} · {p.totalStars} Bintang
                            </p>
                          </div>
                          {isActive && <Check className="w-4 h-4 shrink-0 text-[#145A43]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
