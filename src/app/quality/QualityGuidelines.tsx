'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileText,
  Info,
  Sliders,
  Video,
} from 'lucide-react';

interface GuidelineItem {
  id: string;
  num: number;
  text: string;
  subItems?: string[];
  detail?: string;
}

const PRE_PRODUCTION_ITEMS: GuidelineItem[] = [
  {
    id: 'pre-1',
    num: 1,
    text: 'Penjadwalan idealnya H-7, bertanya ke ID jika belum konfirmasi',
    detail:
      'Pastikan timeline terjadwal dengan baik untuk menghindari bentrok jadwal studio atau ketersediaan kru.',
  },
  {
    id: 'pre-2',
    num: 2,
    text: 'Persiapkan jika ada permintaan khusus dari dosen',
    detail:
      'Koordinasikan kebutuhan teknis khusus (misalnya alat peraga, setup tangkapan layar tambahan) sebelum proses rekaman dimulai.',
  },
  {
    id: 'pre-3',
    num: 3,
    text: 'Minta script, PPT, referensi aset (misalnya gambar medis untuk FK) dosen ke tim ID. Kalau bisa sudah masuk di sharepoint',
    detail:
      'Aset pendukung sebaiknya sudah diunggah di SharePoint agar siap digunakan dan diintegrasikan saat taping.',
  },
];

const TAPING_CAMERA_ITEMS: GuidelineItem[] = [
  {
    id: 'cam-1',
    num: 1,
    text: 'Persiapan minimal 30 menit sebelum taping. Wajib mempersiapkan: battery charged, kamera + memory (ssd (priority)/sd card), audio, lighting, prompter dan/atau ppt, posisi pembicara (blocking).',
    detail:
      'Lakukan checklist fisik ini setiap sebelum rekaman untuk menghindari kendala teknis di tengah jalan.',
  },
  {
    id: 'cam-2',
    num: 2,
    text: 'Pakai dua kamera (Lumix S5Xii)',
    detail:
      'Setup multi-camera memberikan opsi sudut pengambilan gambar (angle) yang lebih dinamis saat editing.',
  },
  {
    id: 'cam-3',
    num: 3,
    text: 'Resolusi (minimal Full HD)',
    detail: 'Standar ketajaman video pembelajaran UPH untuk kenyamanan belajar mahasiswa.',
  },
  {
    id: 'cam-4',
    num: 4,
    text: 'Shutter Speed minimal 24 fps',
    detail:
      'Gunakan kelipatan yang sesuai (misalnya 1/50 detik) untuk pergerakan gambar yang natural.',
  },
  {
    id: 'cam-5',
    num: 5,
    text: 'Menggunakan profil warna Standard/Natural (WB 5100-5600K). Sesuaikan dengan skintone objek.',
    detail: 'Atur White Balance agar warna kulit subjek terlihat akurat dan konsisten.',
  },
  {
    id: 'cam-6',
    num: 6,
    text: 'Menggunakan dual native ISO 100 atau 640 (640 jika low light)',
    detail:
      'Dual native ISO membantu menjaga kualitas sinyal sensor dan meminimalkan noise pada kondisi kurang cahaya.',
  },
  {
    id: 'cam-7',
    num: 7,
    text: 'Aperture f:2.8 - f:4.0 (Jika group, gunakan f:4.0)',
    detail:
      'Aperture lebih sempit memastikan semua objek dalam grup tetap berada dalam bidang fokus.',
  },
  {
    id: 'cam-8',
    num: 8,
    text: 'Filter Camera: Gunakan filter VND-CPL jika objek menggunakan kacamata atau banyak refleksi',
    detail: 'Membantu mengeleminasi pantulan cahaya lampu studio pada kacamata dosen.',
  },
  {
    id: 'cam-9',
    num: 9,
    text: 'Gunakan Focal Length 35mm untuk Cam 1 dan 50mm - 70mm untuk Cam 2',
    detail: 'Cam 1 untuk wide/medium shot, Cam 2 untuk tight/close-up shot portrait.',
  },
  {
    id: 'cam-10',
    num: 10,
    text: 'Prompter digunakan di camera 1',
    detail:
      'Memudahkan dosen membaca script sambil tetap menatap lensa kamera utama secara natural.',
  },
];

const TAPING_AUDIO_ITEMS: GuidelineItem[] = [
  {
    id: 'aud-1',
    num: 11,
    text: 'Untuk audio, minimal bitrate 24-bit, resolution 48khz.',
    detail:
      'Standar kualitas audio resolusi tinggi untuk mempermudah pemrosesan audio lebih lanjut.',
  },
  {
    id: 'aud-2',
    num: 12,
    text: 'Untuk perekaman audio: gunakan Zoom H8 dan Shotgun Mic Sennheiser MKE 600 (prioritas), atau clip-on Hollyland (dimasukkan ke HP/tablet).',
    detail:
      'Prioritaskan shotgun mic untuk suara ruang yang jernih, gunakan clip-on jika dosen aktif bergerak atau membutuhkan setup ringkas.',
  },
];

const TAPING_LIGHTING_ITEMS: GuidelineItem[] = [
  {
    id: 'lit-1',
    num: 13,
    text: 'Menggunakan prinsip 3-point lighting:',
    detail:
      'Pengaturan pencahayaan tiga titik standar industri untuk memberikan dimensi dan memisahkan subjek dari latar belakang.',
  },
];

const EDITING_ITEMS: GuidelineItem[] = [
  {
    id: 'edt-1',
    num: 1,
    text: 'Untuk video di dalam satu mata kuliah, diusahakan memiliki style video + editing (konsep, colour grading, lighting, font/typeface, assets) yang sama/mendekati.',
    detail: 'Konsistensi estetik membangun identitas visual materi kuliah yang profesional.',
  },
  {
    id: 'edt-2',
    num: 2,
    text: 'Menggunakan DCS Approved assets:',
    subItems: [
      'Font (Judul, Subjudul, Isi, details, subtitle)',
      'Lower Third',
      'UPH Opening and Closing scene',
    ],
    detail: 'Wajib menggunakan template aset resmi yang telah disetujui untuk keseragaman brand UPH.',
  },
  {
    id: 'edt-3',
    num: 3,
    text: 'Menggunakan audio yang sudah diedit oleh sound engineer (prioritas). Jika di kondisi tertentu harus menggunakan audio yang belum diedit oleh sound engineer, maka video harus diupdate di kemudian hari menggunakan audio yang sudah diedit.',
    detail:
      'Pastikan kualitas audio maksimal. Jika terpaksa rilis dengan audio mentah, jadwalkan revisi audio sesegera mungkin.',
  },
];

/** Compact 5-criterion rubric sheet shown inside the Peer Review drawer while scoring. */
export function QualityGuidelinesQuickReference() {
  const columns = [
    {
      title: 'Lighting',
      dot: 'bg-amber-500',
      points: [
        '3-point balance (Key 70–100%, Fill 30–70%, Back/Rim depth)',
        'Natural skin tone (WB 5100–5600K), low noise',
        'Minimal lens/glasses glare (VND-CPL)',
      ],
    },
    {
      title: 'Framing',
      dot: 'bg-emerald-500',
      points: [
        'Multi-cam cuts (35mm medium + 50–70mm close-up)',
        'Sharp focus (f/2.8–f/4.0), balanced headroom',
        'Natural eye-line on prompter (Cam 1)',
      ],
    },
    {
      title: 'Typography & Layout',
      dot: 'bg-indigo-500',
      points: [
        'DCS approved fonts, Lower Third, UPH Intro/Outro',
        'Consistent colour grading & course style',
        'Readable text hierarchy & clean subtitles',
      ],
    },
    {
      title: 'Sound',
      dot: 'bg-cyan-500',
      points: [
        'Processed by Sound Engineer (priority)',
        'Clean voice clarity, low room noise floor',
        'Balanced loudness & tight audio-video sync',
      ],
    },
    {
      title: 'Additional Values',
      dot: 'bg-blue-500',
      points: [
        'Motion graphics or animations that aid clarity',
        'Relevant B-roll, diagrams, or visual callouts',
        'Supports teaching rather than distracting',
      ],
    },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-[var(--brand)]" />
          <h3 className="font-display text-[13.5px] font-bold text-slate-900">
            DCS Quality Rubric Reference
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
          <span>
            <strong className="font-semibold text-slate-700">1</strong> Needs major work
          </span>
          <span className="text-slate-300">·</span>
          <span>
            <strong className="font-semibold text-slate-700">3</strong> Meets standard
          </span>
          <span className="text-slate-300">·</span>
          <span>
            <strong className="font-semibold text-slate-700">5</strong> Exemplary
          </span>
        </div>
      </div>

      <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x lg:grid-cols-5 lg:divide-y-0">
        {columns.map((col) => (
          <div key={col.title} className="p-4">
            <h4 className="flex items-center gap-2 text-[13px] font-bold text-slate-900">
              <span className={`h-2 w-2 shrink-0 rounded-full ${col.dot}`} />
              <span>{col.title}</span>
            </h4>
            <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
              {col.points.map((pt) => (
                <li key={pt} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-300" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

interface QualityGuidelinesProps {
  pendingCount: number;
  activeCycleName: string | null;
  onOpenPeerReview: () => void;
}

export function QualityGuidelines({
  pendingCount,
  activeCycleName,
  onOpenPeerReview,
}: QualityGuidelinesProps) {
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedItems((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  return (
    <div className="space-y-8">
      {/* 1. PRE-PRODUCTION CARD */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-3 border-b border-blue-100 bg-blue-50/50 px-6 py-4">
          <div className="rounded-lg bg-blue-600 p-2 text-white">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold leading-none text-blue-950">
              Pre-production
            </h2>
            <p className="mt-1 text-xs text-blue-700/80">
              Perencanaan matang, jadwal ideal, dan koordinasi aset materi kuliah.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {PRE_PRODUCTION_ITEMS.map((item) => (
            <StaticGuidelineRow
              key={item.id}
              item={item}
              isExpanded={!!expandedItems[item.id]}
              onToggleExpand={toggleExpand}
              themeColor="blue"
            />
          ))}
        </div>
      </div>

      {/* 2. TAPING CARD */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-3 border-b border-emerald-100 bg-emerald-50/50 px-6 py-4">
          <div className="rounded-lg bg-emerald-600 p-2 text-white">
            <Video className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold leading-none text-emerald-950">
              Taping (Production)
            </h2>
            <p className="mt-1 text-xs text-emerald-700/80">
              Standar setup multi-camera, setingan audio, dan pencahayaan studio.
            </p>
          </div>
        </div>

        <div className="space-y-6 p-6">
          <div>
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Camera settings &amp; setup
            </h3>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
              {TAPING_CAMERA_ITEMS.map((item) => (
                <StaticGuidelineRow
                  key={item.id}
                  item={item}
                  isExpanded={!!expandedItems[item.id]}
                  onToggleExpand={toggleExpand}
                  themeColor="emerald"
                />
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />
              Audio capture settings
            </h3>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
              {TAPING_AUDIO_ITEMS.map((item) => (
                <StaticGuidelineRow
                  key={item.id}
                  item={item}
                  isExpanded={!!expandedItems[item.id]}
                  onToggleExpand={toggleExpand}
                  themeColor="cyan"
                />
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Studio lighting configuration
            </h3>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
              {TAPING_LIGHTING_ITEMS.map((item) => (
                <StaticGuidelineRow
                  key={item.id}
                  item={item}
                  isExpanded={!!expandedItems[item.id]}
                  onToggleExpand={toggleExpand}
                  themeColor="amber"
                />
              ))}

              <div className="space-y-4 bg-amber-50/20 p-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="space-y-2 rounded-xl border border-amber-100/70 bg-white p-4 shadow-2xs">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-800">Point 1</span>
                      <span className="font-semibold text-amber-600">70%–100% intensity</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-800">Key Light</h4>
                    <p className="text-xs leading-relaxed text-slate-500">
                      <strong className="font-semibold text-slate-700">Godox SL 120 Mark III</strong>
                      <br />
                      Diletakkan di sebelah kanan kamera utama, posisi menghadap ke bawah ~45 derajat.
                    </p>
                  </div>

                  <div className="space-y-2 rounded-xl border border-amber-100/70 bg-white p-4 shadow-2xs">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-800">Point 2</span>
                      <span className="font-semibold text-amber-600">30%–70% intensity</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-800">Fill Light</h4>
                    <p className="text-xs leading-relaxed text-slate-500">
                      <strong className="font-semibold text-slate-700">Godox SL 120 Mark III</strong>
                      <br />
                      Posisi berseberangan dengan key light untuk melembutkan bayangan objek.
                    </p>
                  </div>

                  <div className="space-y-2 rounded-xl border border-amber-100/70 bg-white p-4 shadow-2xs">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-800">Point 3</span>
                      <span className="font-semibold text-emerald-600">Cinematic depth</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-800">Back / Rim / Hair Light</h4>
                    <p className="text-xs leading-relaxed text-slate-500">
                      <strong className="font-semibold text-slate-700">Godox TL 60 / Lampu Hias</strong>
                      <br />
                      Fungsi untuk estetika dan memberikan depth / kesan cinematic pada video pembelajaran.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. EDITING & ASSETS CARD */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-3 border-b border-indigo-100 bg-indigo-50/50 px-6 py-4">
          <div className="rounded-lg bg-indigo-600 p-2 text-white">
            <Sliders className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold leading-none text-indigo-950">
              Editing, audio &amp; approved assets
            </h2>
            <p className="mt-1 text-xs text-indigo-700/80">
              Standar branding aset DCS, style editing konsisten, dan pemrosesan audio engineer.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {EDITING_ITEMS.map((item) => (
            <StaticGuidelineRow
              key={item.id}
              item={item}
              isExpanded={!!expandedItems[item.id]}
              onToggleExpand={toggleExpand}
              themeColor="indigo"
            />
          ))}
        </div>
      </div>

      {/* Bottom Live Banner: Peer-Review System */}
      <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-2xl border border-slate-800 bg-[#0b1220] p-6 text-white shadow-sm md:flex-row md:items-center">
        <div className="max-w-2xl space-y-1.5">
          <h3 className="font-display text-lg font-bold tracking-tight">
            Sistem Scoring Peer-Review DCS
          </h3>
          <p className="text-[13px] leading-relaxed text-slate-300">
            {activeCycleName
              ? `Siklus aktif: ${activeCycleName}. Evaluasi silang acak antar anggota tim sudah aktif — gunakan panduan kualitas di atas saat menilai video yang ditugaskan kepada Anda.`
              : 'Setiap semester, anggota tim menerima sampel video acak (tanpa mengetahui pembuatnya) untuk menilai kualitas pencahayaan, framing, tipografi, audio, dan nilai tambah.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPeerReview}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 self-start rounded-xl bg-[var(--brand)] px-4 py-2.5 text-[13.5px] font-semibold text-white transition-colors duration-150 hover:bg-[var(--brand-hover)] md:self-auto"
        >
          <ClipboardCheck className="h-4 w-4" />
          <span>
            {pendingCount > 0
              ? `Open Peer Review (${pendingCount} pending)`
              : 'Open Peer Review'}
          </span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

interface StaticGuidelineRowProps {
  item: GuidelineItem;
  isExpanded: boolean;
  onToggleExpand: (id: string) => void;
  themeColor: 'blue' | 'emerald' | 'cyan' | 'amber' | 'indigo';
}

function StaticGuidelineRow({
  item,
  isExpanded,
  onToggleExpand,
  themeColor,
}: StaticGuidelineRowProps) {
  const colors = {
    blue: {
      bulletBg: 'bg-blue-50 text-blue-700',
      rowBg: 'hover:bg-blue-50/10',
    },
    emerald: {
      bulletBg: 'bg-emerald-50 text-emerald-700',
      rowBg: 'hover:bg-emerald-50/10',
    },
    cyan: {
      bulletBg: 'bg-cyan-50 text-cyan-700',
      rowBg: 'hover:bg-cyan-50/10',
    },
    amber: {
      bulletBg: 'bg-amber-50 text-amber-700',
      rowBg: 'hover:bg-amber-50/10',
    },
    indigo: {
      bulletBg: 'bg-indigo-50 text-indigo-700',
      rowBg: 'hover:bg-indigo-50/10',
    },
  }[themeColor];

  return (
    <div className={`flex items-start gap-4 p-4 transition-colors duration-150 sm:p-5 ${colors.rowBg}`}>
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${colors.bulletBg}`}
      >
        {item.num}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-semibold leading-snug text-slate-800">{item.text}</p>

          {item.detail && (
            <button
              type="button"
              onClick={() => onToggleExpand(item.id)}
              className="cursor-pointer rounded-md p-0.5 text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-600"
              title="Tampilkan Detail Penjelasan"
            >
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          )}
        </div>

        {item.subItems && (
          <ul className="mt-3 space-y-1.5 border-l-2 border-indigo-200 pl-4 text-xs font-medium text-slate-500">
            {item.subItems.map((sub, index) => (
              <li key={index} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                <span>{sub}</span>
              </li>
            ))}
          </ul>
        )}

        {isExpanded && item.detail && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <span className="mb-0.5 block font-bold text-slate-700">Penjelasan Tambahan:</span>
              {item.detail}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
