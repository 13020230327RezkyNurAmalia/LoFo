
/* =====================================================
   LOFO - LOST AND FOUND UMI
   SCRIPT.JS VERSI PERBAIKAN
===================================================== */

document.addEventListener("DOMContentLoaded", function () {

    const API_BARANG = "/api/barang";
    const API_KATEGORI = "/api/kategori";
    const API_TAMBAH = "/api/tambah-barang";

    // Gunakan nama file detail yang tersedia.
    const HALAMAN_DETAIL = "detail-barang.html";

    let cacheBarang = [];

    /* =====================================================
       FUNGSI UMUM
    ===================================================== */

    function normalisasi(nilai) {
        return String(nilai || "")
            .trim()
            .toLowerCase();
    }

    function formatTanggal(tanggal) {
        if (!tanggal) return "-";

        const date = new Date(tanggal + "T00:00:00");

        if (isNaN(date.getTime())) return "-";

        return date.toLocaleDateString("id-ID", {
            day: "2-digit",
            month: "long",
            year: "numeric"
        });
    }

    function urlFoto(namaFile) {
        if (!namaFile) return "";

        if (String(namaFile).startsWith("/")) {
            return new URL(namaFile, document.baseURI).href;
        }

        return new URL(
            "uploads/" + encodeURIComponent(namaFile),
            document.baseURI
        ).href;
    }

    async function ambilJSON(url, options = {}) {
        const response = await fetch(url, options);

        const teks = await response.text();

        let hasil;

        try {
            hasil = JSON.parse(teks);
        } catch {
            throw new Error(
                "Server tidak mengirim JSON yang valid. Periksa Netlify Function."
            );
        }

        if (!response.ok || hasil.success !== true) {
            throw new Error(
                hasil.message || "Terjadi kesalahan pada server."
            );
        }

        return hasil;
    }

    async function ambilBarang() {
        const hasil = await ambilJSON(API_BARANG);

        if (!Array.isArray(hasil.data)) {
            throw new Error("Data barang tidak berbentuk array.");
        }

        cacheBarang = hasil.data;

        return cacheBarang;
    }

    function tampilkanPesan(container, pesan) {
        if (!container) return;

        container.innerHTML = "";

        const p = document.createElement("p");
        p.textContent = pesan;
        p.style.textAlign = "center";
        p.style.padding = "25px";

        container.appendChild(p);
    }

    function cocokKategori(barang, pilihan) {
        if (!pilihan) return true;

        return (
            String(barang.id_kategori) === String(pilihan) ||
            normalisasi(barang.kategori) === normalisasi(pilihan)
        );
    }

    function cocokStatus(barang, pilihan) {
        if (!pilihan) return true;

        return normalisasi(barang.status) === normalisasi(pilihan);
    }

    function buatStatus(status) {
        const elemen = document.createElement("span");

        elemen.className = "status";
        elemen.textContent = status || "Belum Diambil";

        if (normalisasi(status).includes("dikembalikan")) {
            elemen.classList.add("dikembalikan");
        } else {
            elemen.classList.add("belum-diambil");
        }

        return elemen;
    }

    function buatGambar(namaFile, namaBarang, className = "") {
        const gambar = document.createElement("img");

        if (className) {
            gambar.className = className;
        }

        gambar.alt = namaBarang || "Foto barang";
        gambar.loading = "lazy";

        if (namaFile) {
            gambar.src = urlFoto(namaFile);

            gambar.onerror = function () {
                gambar.style.display = "none";
            };
        } else {
            gambar.style.display = "none";
        }

        return gambar;
    }

    /* =====================================================
       1. MEMUAT KATEGORI DARI DATABASE
    ===================================================== */

    async function muatKategori() {
        const select = document.getElementById("kategoriBarang");

        if (!select) return;

        try {
            const hasil = await ambilJSON(API_KATEGORI);

            if (!Array.isArray(hasil.data)) {
                throw new Error("Data kategori tidak valid.");
            }

            select.innerHTML =
                '<option value="">Pilih Kategori</option>';

            hasil.data.forEach(function (kategori) {
                const option = document.createElement("option");

                option.value = kategori.id_kategori;
                option.textContent = kategori.nama_kategori;

                select.appendChild(option);
            });

        } catch (error) {
            console.error("Gagal memuat kategori:", error);
        }
    }

    muatKategori();

    /* =====================================================
       2. BERANDA
       MENAMPILKAN 4 BARANG TERBARU
    ===================================================== */

    const daftarBarangHome =
        document.getElementById("daftarBarang");

    if (daftarBarangHome) {

        const searchHome =
            document.getElementById("searchBarang");

        // Mendukung dua kemungkinan ID dari HTML lama.
        const statusHome =
            document.getElementById("filterStatusDaftar");

        const kategoriHome =
            document.getElementById("filterKategoriDaftar");

        async function tampilkanBarangHome() {

            daftarBarangHome.innerHTML = "";

            try {
                if (cacheBarang.length === 0) {
                    await ambilBarang();
                }

                const keyword = normalisasi(
                    searchHome ? searchHome.value : ""
                );

                const status = statusHome ? statusHome.value : "";
                const kategori = kategoriHome ? kategoriHome.value : "";

                const hasil = cacheBarang
                    .filter(function (barang) {

                        const cocokPencarian =
                            normalisasi(barang.nama_barang).includes(keyword) ||
                            normalisasi(barang.lokasi_ditemukan).includes(keyword) ||
                            normalisasi(barang.deskripsi).includes(keyword);

                        return (
                            cocokPencarian &&
                            cocokStatus(barang, status) &&
                            cocokKategori(barang, kategori)
                        );
                    })
                    .sort(function (a, b) {
                        return new Date(b.created_at) -
                               new Date(a.created_at);
                    })
                    .slice(0, 4);

                if (hasil.length === 0) {
                    tampilkanPesan(
                        daftarBarangHome,
                        "Belum ada barang yang sesuai dengan pencarian."
                    );
                    return;
                }

                hasil.forEach(function (barang) {

                    const card = document.createElement("div");
                    card.className = "barang-card";

                    const gambar = buatGambar(
                        barang.foto,
                        barang.nama_barang
                    );

                    const info = document.createElement("div");
                    info.className = "barang-info";

                    const nama = document.createElement("h3");
                    nama.textContent = barang.nama_barang || "-";

                    const lokasi = document.createElement("p");
                    lokasi.textContent =
                        "📍 " + (barang.lokasi_ditemukan || "-");

                    const kategori = document.createElement("p");
                    kategori.textContent =
                        "Kategori: " + (barang.kategori || "-");

                    const statusBarang = buatStatus(barang.status);

                    const detail = document.createElement("a");
                    detail.className = "btn-detail";
                    detail.textContent = "Lihat Detail →";
                    detail.href =
                        HALAMAN_DETAIL + "?id=" +
                        encodeURIComponent(barang.id_barang);

                    info.append(
                        nama,
                        lokasi,
                        kategori,
                        statusBarang,
                        detail
                    );

                    card.append(gambar, info);
                    daftarBarangHome.appendChild(card);
                });

            } catch (error) {
                console.error("Beranda gagal dimuat:", error);

                tampilkanPesan(
                    daftarBarangHome,
                    "Gagal mengambil data barang. Periksa koneksi server."
                );
            }
        }

        if (searchHome) {
            searchHome.addEventListener("input", tampilkanBarangHome);
        }

        if (statusHome) {
            statusHome.addEventListener("change", tampilkanBarangHome);
        }

        if (kategoriHome) {
            kategoriHome.addEventListener("change", tampilkanBarangHome);
        }

        tampilkanBarangHome();
    }

    /* =====================================================
       3. HALAMAN POSTING BARANG
    ===================================================== */

    const formPosting = document.getElementById("formPosting");

    if (formPosting) {

        const fotoBarang =
            document.getElementById("fotoBarang");

        const previewFoto =
            document.getElementById("previewFoto");

        const tombolSubmit =
            formPosting.querySelector('[type="submit"]');

        const maksimalUkuran = 5 * 1024 * 1024;

        /* PREVIEW FOTO */

        if (fotoBarang && previewFoto) {

            fotoBarang.addEventListener("change", function () {

                const file = fotoBarang.files[0];

                previewFoto.style.display = "none";
                previewFoto.src = "";

                if (!file) return;

                if (!["image/jpeg", "image/png"].includes(file.type)) {
                    alert("Format foto harus JPG, JPEG, atau PNG.");
                    fotoBarang.value = "";
                    return;
                }

                if (file.size > maksimalUkuran) {
                    alert("Ukuran foto maksimal 5 MB.");
                    fotoBarang.value = "";
                    return;
                }

                const reader = new FileReader();

                reader.onload = function (event) {
                    previewFoto.src = event.target.result;
                    previewFoto.style.display = "block";
                };

                reader.readAsDataURL(file);
            });
        }

        /* POPUP SUKSES DAN TOKEN */

        function tampilkanPopupSukses(data) {

            const popupLama = document.getElementById("popupPostingSukses");

            if (popupLama) popupLama.remove();

            const popup = document.createElement("div");
            popup.id = "popupPostingSukses";
            popup.className = "popup-posting-sukses";

            popup.style.cssText = `
                position:fixed;
                inset:0;
                background:rgba(0,0,0,.65);
                display:flex;
                align-items:center;
                justify-content:center;
                z-index:99999;
                padding:20px;
            `;

            const kotak = document.createElement("div");
            kotak.className = "popup-posting-kotak";

            const ikon = document.createElement("div");
            ikon.textContent = "✓";
            ikon.className = "popup-posting-ikon";

            const judul = document.createElement("h2");
            judul.textContent = "Barang Berhasil Diposting!";
            judul.style.color = "#15803d";

            const deskripsi = document.createElement("p");
            deskripsi.textContent =
                "Simpan kode pengelolaan berikut. Kode ini diperlukan untuk mengubah status barang ketika sudah dikembalikan.";

            if (data.telegram_status === "partial") {
                const peringatanTelegram = document.createElement("p");
                peringatanTelegram.textContent = data.telegram_pesan ||
                    "Barang tersimpan, tetapi notifikasi hanya terkirim ke sebagian grup Telegram.";
                peringatanTelegram.style.cssText =
                    "color:#b45309;font-size:13px;line-height:1.5;";
                kotak.append(ikon, judul, deskripsi, peringatanTelegram);
            } else if (data.telegram_terkirim === false) {
                const peringatanTelegram = document.createElement("p");
                peringatanTelegram.textContent = data.telegram_pesan
                    ? "Barang tersimpan, tetapi notifikasi Telegram gagal: " +
                        data.telegram_pesan
                    : "Barang tersimpan, tetapi tidak semua notifikasi Telegram berhasil dikirim. Hubungi admin.";
                peringatanTelegram.style.cssText =
                    "color:#b91c1c;font-size:13px;line-height:1.5;";
                kotak.append(ikon, judul, deskripsi, peringatanTelegram);
            } else {
                kotak.append(ikon, judul, deskripsi);
            }

            const kode = document.createElement("div");
            kode.textContent = data.token_edit || "Token tidak diterima server.";
            kode.className = "popup-posting-kode";

            const peringatan = document.createElement("p");
            peringatan.textContent =
                "⚠️ Simpan dan jangan bagikan kode pengelolaan ini. Kode hanya ditampilkan setelah posting berhasil.";

            peringatan.style.cssText = `
                color:#b45309;
                font-size:13px;
                line-height:1.5;
            `;

            const tombolSalin = document.createElement("button");
            tombolSalin.textContent = "Salin Kode Pengelolaan";
            tombolSalin.type = "button";
            tombolSalin.className = "popup-posting-tombol popup-posting-salin";

            tombolSalin.addEventListener("click", async function () {
                try {
                    await navigator.clipboard.writeText(data.token_edit);
                    tombolSalin.textContent = "✓ Kode Berhasil Disalin";
                    tombolSalin.classList.add("berhasil");
                } catch {
                    const pilihan = document.createRange();
                    pilihan.selectNodeContents(kode);
                    const seleksi = window.getSelection();
                    seleksi.removeAllRanges();
                    seleksi.addRange(pilihan);
                    alert("Kode sudah dipilih. Tekan Ctrl+C untuk menyalinnya.");
                }
            });

            const tombolBeranda = document.createElement("button");
            tombolBeranda.textContent = "Kembali ke Beranda";
            tombolBeranda.type = "button";
            tombolBeranda.className = "popup-posting-tombol popup-posting-beranda";

            tombolBeranda.addEventListener("click", function () {
                window.location.href = "index.html";
            });

            kotak.append(
                kode,
                peringatan,
                tombolSalin,
                tombolBeranda
            );

            popup.appendChild(kotak);
            document.body.appendChild(popup);
        }
        
        /* PROSES POSTING */

        formPosting.addEventListener("submit", async function (event) {

            event.preventDefault();

            if (!formPosting.reportValidity()) return;

            const fileFoto = fotoBarang ? fotoBarang.files[0] : null;

            if (!fileFoto) {
                alert("Silakan pilih foto barang.");
                return;
            }

            if (fileFoto.size > maksimalUkuran) {
                alert("Ukuran foto maksimal 5 MB.");
                return;
            }

            const formData = new FormData(formPosting);

            const kategori =
                document.getElementById("kategoriBarang");

            // Nama field harus sesuai dengan Netlify Function.
            formData.set(
                "id_kategori",
                kategori ? kategori.value : ""
            );

            formData.set("foto_barang", fileFoto);

            if (tombolSubmit) {
                tombolSubmit.disabled = true;
                tombolSubmit.textContent = "Mengirim...";
            }

            try {

                const hasil = await ambilJSON(
                    API_TAMBAH,
                    {
                        method: "POST",
                        body: formData
                    }
                );

                if (!hasil.data || !hasil.data.token_edit) {
                throw new Error(
                    "Posting berhasil, tetapi kode pengelolaan tidak diterima dari Netlify Function."
                );
            }

            if (hasil.data.telegram_status !== "sent") {
                console.warn(
                    "Barang tersimpan tetapi notifikasi Telegram tidak terkirim penuh:",
                    hasil.data.telegram_pesan
                );
            }

            formPosting.reset();

                if (previewFoto) {
                    previewFoto.src = "";
                    previewFoto.style.display = "none";
                }

                tampilkanPopupSukses(hasil.data);

            } catch (error) {

                console.error("Gagal posting:", error);

                alert(
                    "Gagal memposting barang.\n\n" +
                    error.message
                );

            } finally {

                if (tombolSubmit) {
                    tombolSubmit.disabled = false;
                    tombolSubmit.textContent = "Posting Barang";
                }
            }
        });
    }

    /* =====================================================
       4. HALAMAN DAFTAR BARANG
    ===================================================== */

    const containerDaftar =
        document.getElementById("daftarSemuaBarang");

    if (containerDaftar) {

        const searchInput =
            document.getElementById("searchDaftar");

        const filterStatus =
            document.getElementById("filterStatusDaftar");

        const filterKategori =
            document.getElementById("filterKategoriDaftar");

        const jumlahBarang =
            document.getElementById("jumlahBarang");

        const pesanKosong =
            document.getElementById("pesanBarangKosong");

        async function tampilkanDaftarBarang() {

            containerDaftar.innerHTML = "";

            try {

                if (cacheBarang.length === 0) {
                    await ambilBarang();
                }

                const keyword = normalisasi(
                    searchInput ? searchInput.value : ""
                );

                const status = filterStatus ? filterStatus.value : "";
                const kategori = filterKategori ? filterKategori.value : "";

                const hasil = cacheBarang
                    .filter(function (barang) {

                        const cocokPencarian =
                            normalisasi(barang.nama_barang).includes(keyword) ||
                            normalisasi(barang.lokasi_ditemukan).includes(keyword) ||
                            normalisasi(barang.deskripsi).includes(keyword);

                        return (
                            cocokPencarian &&
                            cocokStatus(barang, status) &&
                            cocokKategori(barang, kategori)
                        );
                    })
                    .sort(function (a, b) {
                        return new Date(b.created_at) -
                               new Date(a.created_at);
                    });

                if (jumlahBarang) {
                    jumlahBarang.textContent =
                        "Menampilkan " + hasil.length +
                        " dari " + cacheBarang.length + " barang";
                }

                if (pesanKosong) {
                    pesanKosong.style.display =
                        hasil.length === 0 ? "block" : "none";
                }

                if (hasil.length === 0) return;

                hasil.forEach(function (barang) {

                    const card = document.createElement("div");
                    card.className = "daftar-card";

                    const gambar = buatGambar(
                        barang.foto,
                        barang.nama_barang
                    );

                    const content = document.createElement("div");
                    content.className = "daftar-card-content";

                    const nama = document.createElement("h3");
                    nama.textContent = barang.nama_barang || "-";

                    const kategori = document.createElement("p");
                    kategori.textContent =
                        "Kategori: " + (barang.kategori || "-");

                    const lokasi = document.createElement("p");
                    lokasi.textContent =
                        "📍 " + (barang.lokasi_ditemukan || "-");

                    const tanggal = document.createElement("p");
                    tanggal.textContent =
                        "📅 " + formatTanggal(barang.tanggal_ditemukan);

                    const status = buatStatus(barang.status);

                    const detail = document.createElement("a");
                    detail.className = "btn-detail";
                    detail.textContent = "Lihat Detail →";
                    detail.href =
                        HALAMAN_DETAIL + "?id=" +
                        encodeURIComponent(barang.id_barang);

                    content.append(
                        nama,
                        kategori,
                        lokasi,
                        tanggal,
                        status,
                        detail
                    );

                    card.append(gambar, content);
                    containerDaftar.appendChild(card);
                });

            } catch (error) {

                console.error("Daftar barang gagal dimuat:", error);

                tampilkanPesan(
                    containerDaftar,
                    "Gagal mengambil data barang dari server."
                );
            }
        }

        if (searchInput) {
            searchInput.addEventListener("input", tampilkanDaftarBarang);
        }

        if (filterStatus) {
            filterStatus.addEventListener("change", tampilkanDaftarBarang);
        }

        if (filterKategori) {
            filterKategori.addEventListener("change", tampilkanDaftarBarang);
        }

        tampilkanDaftarBarang();
    }

    /* =====================================================
       5. HALAMAN DETAIL BARANG
    ===================================================== */

    const containerDetail =
        document.getElementById("detailBarang");

    if (containerDetail) {

        async function tampilkanDetailBarang() {

            try {

                const parameterURL =
                    new URLSearchParams(window.location.search);

                const idBarang = parameterURL.get("id");

                if (!idBarang) {
                    tampilkanPesan(
                        containerDetail,
                        "ID barang tidak ditemukan."
                    );
                    return;
                }

                const hasil = await ambilJSON(API_BARANG);

                const barang = hasil.data.find(function (item) {
                    return String(item.id_barang) === String(idBarang);
                });

                if (!barang) {
                    tampilkanPesan(
                        containerDetail,
                        "Barang tidak ditemukan."
                    );
                    return;
                }

                const card = document.createElement("div");
                card.className = "detail-card";

                const gambar = buatGambar(
                    barang.foto,
                    barang.nama_barang,
                    "detail-foto"
                );

                const info = document.createElement("div");
                info.className = "detail-info";

                const nama = document.createElement("h2");
                nama.textContent = barang.nama_barang || "-";

                const kategori = document.createElement("p");
                kategori.textContent =
                    "Kategori: " + (barang.kategori || "-");

                const lokasi = document.createElement("p");
                lokasi.textContent =
                    "📍 Lokasi ditemukan: " +
                    (barang.lokasi_ditemukan || "-");

                const tanggal = document.createElement("p");
                tanggal.textContent =
                    "📅 Tanggal ditemukan: " +
                    formatTanggal(barang.tanggal_ditemukan);

                const status = buatStatus(barang.status);

                const judulDeskripsi = document.createElement("h3");
                judulDeskripsi.textContent = "Deskripsi Barang";

                const deskripsi = document.createElement("p");
                deskripsi.textContent =
                    barang.deskripsi || "Tidak ada deskripsi.";

                const judulKontak = document.createElement("h3");
                judulKontak.textContent = "Kontak Penemu";

                const kontak = document.createElement("p");
                kontak.textContent =
                    barang.kontak_penemu || "Kontak tidak tersedia.";

                info.append(
                    nama,
                    kategori,
                    lokasi,
                    tanggal,
                    status,
                    judulDeskripsi,
                    deskripsi,
                    judulKontak,
                    kontak
                );

                if (normalisasi(barang.status) !== "sudah dikembalikan") {
                    const kelola = document.createElement("section");
                    kelola.className = "kelola-barang";

                    const tombolEdit = document.createElement("button");
                    tombolEdit.type = "button";
                    tombolEdit.className = "btn-kelola";
                    tombolEdit.textContent = "Edit / Kelola Barang";
                    tombolEdit.setAttribute("aria-expanded", "false");

                    const panelKelola = document.createElement("div");
                    panelKelola.className = "panel-kelola";
                    panelKelola.hidden = true;

                    const judulKelola = document.createElement("h3");
                    judulKelola.textContent = "Tandai Barang Dikembalikan";

                    const keterangan = document.createElement("p");
                    keterangan.textContent =
                        "Masukkan kode pengelolaan yang ditampilkan saat barang diposting.";

                    const formKelola = document.createElement("form");
                    formKelola.className = "form-kelola";

                    const labelToken = document.createElement("label");
                    const idInputToken = "tokenEdit-" + barang.id_barang;
                    labelToken.htmlFor = idInputToken;
                    labelToken.textContent = "Kode pengelolaan";

                    const inputToken = document.createElement("input");
                    inputToken.id = idInputToken;
                    inputToken.type = "password";
                    inputToken.name = "token_edit";
                    inputToken.inputMode = "numeric";
                    inputToken.autocomplete = "off";
                    inputToken.placeholder = "Masukkan kode pengelolaan";
                    inputToken.required = true;

                    const tombolKelola = document.createElement("button");
                    tombolKelola.type = "submit";
                    tombolKelola.className = "btn-submit";
                    tombolKelola.textContent = "Tandai Sudah Dikembalikan";

                    const pesanKelola = document.createElement("p");
                    pesanKelola.className = "pesan-kelola";
                    pesanKelola.setAttribute("role", "status");
                    pesanKelola.setAttribute("aria-live", "polite");

                    formKelola.append(
                        labelToken,
                        inputToken,
                        tombolKelola,
                        pesanKelola
                    );

                    tombolEdit.addEventListener("click", function () {
                        const akanDibuka = panelKelola.hidden;
                        panelKelola.hidden = !akanDibuka;
                        tombolEdit.setAttribute(
                            "aria-expanded",
                            String(akanDibuka)
                        );

                        if (akanDibuka) {
                            inputToken.focus();
                        }
                    });

                    formKelola.addEventListener("submit", async function (event) {
                        event.preventDefault();
                        pesanKelola.textContent = "";
                        pesanKelola.classList.remove("error");
                        tombolKelola.disabled = true;
                        tombolKelola.textContent = "Memproses...";

                        try {
                            const formData = new FormData();
                            formData.append("id_barang", barang.id_barang);
                            formData.append(
                                "token_edit",
                                inputToken.value.trim()
                            );

                            const hasilStatus = await ambilJSON(
                                "/api/update-status",
                                {
                                    method: "POST",
                                    body: formData
                                }
                            );

                            pesanKelola.textContent = hasilStatus.message;
                            barang.status = "Sudah Dikembalikan";
                            status.textContent = barang.status;
                            status.classList.remove("belum-diambil");
                            status.classList.add("dikembalikan");
                            kelola.remove();
                            info.appendChild(pesanKelola);
                        } catch (error) {
                            pesanKelola.textContent = error.message;
                            pesanKelola.classList.add("error");
                        } finally {
                            tombolKelola.disabled = false;
                            tombolKelola.textContent =
                                "Tandai Sudah Dikembalikan";
                        }
                    });

                    panelKelola.append(
                        judulKelola,
                        keterangan,
                        formKelola
                    );
                    kelola.append(tombolEdit, panelKelola);
                    info.appendChild(kelola);
                }

                card.append(gambar, info);

                containerDetail.innerHTML = "";
                containerDetail.appendChild(card);

            } catch (error) {

                console.error("Detail barang gagal dimuat:", error);

                tampilkanPesan(
                    containerDetail,
                    "Gagal memuat detail barang."
                );
            }
        }

        tampilkanDetailBarang();
    }

    /* =====================================================
       6. TOMBOL TELEGRAM
    ===================================================== */

    const tombolTelegram =
        document.getElementById("btnTelegram");

    const pilihanGrup =
        document.getElementById("pilihanGrup");

    if (tombolTelegram && pilihanGrup) {

        tombolTelegram.addEventListener("click", function (event) {

            event.preventDefault();

            const sedangTerbuka =
                getComputedStyle(pilihanGrup).display !== "none";

            pilihanGrup.style.display =
                sedangTerbuka ? "none" : "flex";
        });
    }

});
