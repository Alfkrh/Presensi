export type Role = "gapps_admin" | "pkl.admin" | "pembimbing" | "operator" | "peserta";

export const ROLE_LABEL: Record<Role, string> = {
  gapps_admin: "Superadmin G-Apps",
  "pkl.admin": "Admin PKL & Magang",
  pembimbing: "Pembimbing Lapangan",
  operator: "Operator Kepegawaian",
  peserta: "Peserta PKL/Magang",
};

export type Permission =
  | "pkl.presensi.view"
  | "pkl.presensi.verify"
  | "pkl.presensi.batal"
  | "pkl.presensi.manual"
  | "pkl.presensi.izin.view"
  | "pkl.presensi.izin.approve"
  | "pkl.presensi.jurnal.view"
  | "pkl.presensi.jurnal.review"
  | "pkl.presensi.keterlambatan.view"
  | "pkl.presensi.keterlambatan.proses"
  | "pkl.presensi.laporan.view"
  | "pkl.presensi.export"
  | "pkl.presensi.settings_view"
  | "pkl.presensi.settings_manage"
  | "pkl.peserta.manage"
  | "pkl.presensi.portal";

const ALL: Permission[] = [
  "pkl.presensi.view",
  "pkl.presensi.verify",
  "pkl.presensi.batal",
  "pkl.presensi.manual",
  "pkl.presensi.izin.view",
  "pkl.presensi.izin.approve",
  "pkl.presensi.jurnal.view",
  "pkl.presensi.jurnal.review",
  "pkl.presensi.keterlambatan.view",
  "pkl.presensi.keterlambatan.proses",
  "pkl.presensi.laporan.view",
  "pkl.presensi.export",
  "pkl.presensi.settings_view",
  "pkl.presensi.settings_manage",
  "pkl.peserta.manage",
];

export const ROLE_PERMISSIONS: Record<Exclude<Role, "peserta">, Permission[]> = {
  gapps_admin: ALL,
  "pkl.admin": ALL,
  pembimbing: [
    "pkl.presensi.view",
    "pkl.presensi.izin.view",
    "pkl.presensi.izin.approve",
    "pkl.presensi.jurnal.view",
    "pkl.presensi.jurnal.review",
    "pkl.presensi.keterlambatan.view",
    "pkl.presensi.laporan.view",
    "pkl.presensi.export",
    "pkl.presensi.settings_view",
  ],
  operator: [
    "pkl.presensi.view",
    "pkl.presensi.verify",
    "pkl.presensi.manual",
    "pkl.presensi.izin.view",
    "pkl.presensi.izin.approve",
    "pkl.presensi.jurnal.view",
    "pkl.presensi.keterlambatan.view",
    "pkl.presensi.keterlambatan.proses",
    "pkl.presensi.laporan.view",
    "pkl.presensi.export",
    "pkl.presensi.settings_view",
  ],
};

export function permissionsForRole(role: Role): Permission[] {
  if (role === "peserta") return ["pkl.presensi.portal"];
  return ROLE_PERMISSIONS[role] ?? [];
}

export type MenuItem = {
  href: string;
  label: string;
  icon: string;
  permission?: Permission;
  exact?: boolean;
};

export type MenuGroup = { label: string; items: MenuItem[] };

export const ADMIN_MENU: MenuGroup[] = [
  {
    label: "PKL & Magang",
    items: [
      { href: "/pkl-magang/presensi-dashboard", label: "Dashboard Presensi", icon: "dashboard", exact: true },
      { href: "/pkl-magang/presensi-dashboard/data", label: "Data Presensi", icon: "table" },
      { href: "/pkl-magang/presensi-dashboard/izin", label: "Pengajuan Izin", icon: "mail" },
      { href: "/pkl-magang/presensi-dashboard/jurnal-harian", label: "Jurnal Harian", icon: "book" },
      { href: "/pkl-magang/presensi-dashboard/laporan", label: "Laporan Presensi", icon: "chart" },
      { href: "/pkl-magang/presensi-dashboard/keterlambatan", label: "Kelola Keterlambatan", icon: "clock" },
      {
        href: "/pkl-magang/presensi-dashboard/data-peserta",
        label: "Data Peserta",
        icon: "users",
        permission: "pkl.peserta.manage",
      },
    ],
  },
  {
    label: "Pengaturan",
    items: [
      {
        href: "/pkl-magang/settings/presensi",
        label: "Pengaturan Presensi",
        icon: "settings",
        permission: "pkl.presensi.settings_view",
      },
    ],
  },
];

export const JENIS_IZIN = [
  { kode: "TIDAK_MASUK", label: "Tidak Masuk" },
  { kode: "SAKIT", label: "Sakit" },
  { kode: "CUTI", label: "Cuti" },
  { kode: "IZIN_SETENGAH_HARI", label: "Izin Setengah Hari" },
  { kode: "DATANG_TERLAMBAT", label: "Datang Terlambat" },
  { kode: "PULANG_LEBIH_AWAL", label: "Pulang Lebih Awal" },
  { kode: "IZIN_KELUAR", label: "Izin Keluar Sementara" },
  { kode: "KAMPUS_SEKOLAH", label: "Keperluan Kampus/Sekolah" },
  { kode: "PRIBADI", label: "Keperluan Pribadi" },
  { kode: "DARURAT", label: "Darurat" },
  { kode: "LAINNYA", label: "Lainnya" },
] as const;

export type JenisIzin = (typeof JENIS_IZIN)[number]["kode"];

export function labelJenisIzin(kode: string): string {
  return JENIS_IZIN.find((j) => j.kode === kode)?.label ?? kode;
}
