# Laporan Hasil Praktikum: Final Project Aplikasi Berbasis Container

## Identitas Mahasiswa
- **Nama:** I Made Krishna Chandra
- **NIM:** 241354018
- **Kelas:** 4B TRPL
- **Tanggal Praktikum:** 20 Mei 2026

---

## Teknologi & Tools yang Digunakan

- **Sistem Operasi:** Windows (PowerShell)
- **Containerization:** Docker Desktop, Docker Compose, & Docker Hub
- **Bahasa Pemrograman / Framework:** Node.js (Express)
- **Database & Caching:** MySQL 8, Redis (Alpine)
- **Tools Lain:** VS Code, Postman, phpMyAdmin

---

## Langkah-Langkah Praktikum & Dokumentasi

### Langkah 1: Membuat Network

Dalam praktikum ini network dipisah menjadi 2 network, be-net untuk network Backend Service, dan db-net untuk network database

```powershell
# Membuat network be-net
docker network create be-net
```
```powershell
# Membuat network db-net
docker network create db-net
```

### Langkah 2: Membuat Volume Storage Untuk MySQL
Kita buat volume bagi msql agar file tidak hilang saat container di delete
```powershell
docker volume create mysql-storage
```

logs 
````powershell
PS C:\Users\user\project-mc-1> docker volume ls
DRIVER    VOLUME NAME
local     0b41818923bc87cff35b7ae786465fc2dd89140788a9e36f4d964abf6ef4d86c
local     41b60be168ccb94bc3034c20ce08d3a5c58fecaa9cf699025b7b14c21bb68784
local     44edf568880c7983782d73dcfb2cfd7b9226c3e02d47927b1efc1837aa939fc0
local     9180701f374ee9c81021847442edc59fc337ad446b1774677a799341a20a12c8
local     b3e2e72a9bb9ece2e8a3bcc7d6a60f68364fe48126db983caed79d102746547b
local     bacbf2959cd6824c85687f43098c97613fc3ee57aba65794e24a371d7d10d4ad
local     backend_mysql-data
local     mc1-vol
local     mysql-data
local     mysql-storage
local     project-mc-1_mysql-data


PS C:\Users\user\project-mc-1> docker volume inspect project-mc-1_mysql-data
[
    {
        "CreatedAt": "2026-05-20T06:09:32Z",
        "Driver": "local",
        "Labels": {
            "com.docker.compose.config-hash": "515fc3034fd3e80fb91735eb21aff523a22378d6618cb7f12485097498fd7ccc",
            "com.docker.compose.project": "project-mc-1",
            "com.docker.compose.version": "5.1.3",
            "com.docker.compose.volume": "mysql-data"
        },
        "Mountpoint": "/var/lib/docker/volumes/project-mc-1_mysql-data/_data",
        "Name": "project-mc-1_mysql-data",
        "Options": null,
        "Scope": "local"
    }
]
````

### Langkah 3: Membuat docker-compose.yml
Buat docker compose script untuk membuilt kontainer, mengorkestrasikan network sesuai segmentasi (be-net untuk BE service dan sql-net untuk MYSQL)

```powershell
services:
  # ==========================================
  # 1. SERVICE BACKEND (Aplikasi Node.js)
  # ==========================================
  backend:
    # Membangun (build) Docker image menggunakan Dockerfile yang ada di folder './project-app-mc'
    build: ./project-app-mc
    
    # Memberikan nama kustom pada kontainer yang berjalan agar mudah diidentifikasi saat di-inspect
    container_name: project-app-mc-app
    
    # Pemetaan Port (HOST:CONTAINER)
    # Mengambil nilai dari .env (${APP_PORT}). Jika kosong/tidak terbaca, akan default ke port 3000 di laptopmu.
    # Port dalam kontainer tetap berjalan secara konsisten di port 3000.
    ports:
      - "${APP_PORT:-3000}:3000"
      
    # Variabel Lingkungan (Environment Variables) yang dioper ke dalam aplikasi Node.js (app.js)
    environment:
      DB_HOST: mysql           # Merujuk langsung ke nama service MySQL (DNS internal Docker)
      DB_USER: ${DB_USER}       # Mengambil username database dari file .env
      DB_PASSWORD: ${DB_PASSWORD} # Mengambil password database dari file .env
      DB_NAME: ${DB_NAME}       # Mengambil nama database dari file .env
      REDIS_HOST: redis         # Merujuk langsung ke nama service Redis
      APP_PORT: 3000            # Port yang didengarkan oleh framework Express di app.js
      
    # Pembagian Jaringan (Network Isolation)
    # Backend ditaruh di dua network sekaligus agar bisa bertindak sebagai jembatan:
    # - be-net: Untuk menerima request dari luar (Postman / Browser laptopmu)
    # - db-net: Untuk berkomunikasi secara privat ke database & redis di jaringan internal
    networks:
      - be-net
      - db-net
      
    # Menentukan urutan booting kontainer.
    # Backend hanya akan dinyalakan setelah kontainer 'mysql' dan 'redis' berstatus running.
    depends_on:
      - mysql
      - redis

  # ==========================================
  # 2. SERVICE REDIS (Caching / In-Memory DB)
  # ==========================================
  redis:
    # Menggunakan image Redis versi Alpine yang sangat ringan (hanya belasan MB) untuk efisiensi
    image: redis:alpine
    container_name: redis-container
    
    # Isolasi Jaringan: Hanya terhubung ke 'db-net'. 
    # Redis tidak diekspos ke laptopmu (tidak ada port forwarding) sehingga sangat aman dari akses luar.
    networks:
      - db-net

  # ==========================================
  # 3. SERVICE DATABASE (MySQL)
  # ==========================================
  mysql:
    # Menggunakan database MySQL versi resmi (LTS) versi 8
    image: mysql:8
    container_name: mysql-container
    
    # Konfigurasi awal database menggunakan environment variable bawaan image MySQL
    environment:
      MYSQL_ROOT_PASSWORD: ${DB_PASSWORD} # Menentukan password root (diambil dari .env)
      MYSQL_DATABASE: ${DB_NAME}         # Membuat database otomatis saat pertama kali booting
      
    # Penyimpanan Permanen (Data Persistence)
    # Menghubungkan folder data MySQL di dalam kontainer (/var/lib/mysql) ke volume fisik laptop kita (mysql-data).
    # Dengan ini, data CRUD tidak akan hilang meskipun kontainer dimatikan (docker compose down).
    volumes:
      - mysql-data:/var/lib/mysql
      
    # Isolasi Jaringan: MySQL hanya berada di 'db-net'.
    # Database terisolasi dari internet dan komputer host. Hanya backend & phpMyAdmin yang bisa mengaksesnya.
    networks:
      - db-net

  # ==========================================
  # 4. SERVICE DATABASE MANAGEMENT (phpMyAdmin)
  # ==========================================
  phpmyadmin:
    # Menggunakan image phpMyAdmin resmi sebagai GUI berbasis web untuk mengelola MySQL
    image: phpmyadmin/phpmyadmin
    container_name: phpmyadmin-dashboard
    
    # Port Forwarding: Dapat diakses dari browser laptopmu melalui alamat http://localhost:8080
    ports:
      - "8080:80"
      
    # Konfigurasi agar phpMyAdmin otomatis mengarah ke kontainer database 'mysql'
    environment:
      PMA_HOST: mysql
      
    # Harus dimasukkan ke dalam 'db-net' agar phpMyAdmin diizinkan untuk menghubungi database MySQL
    networks:
      - db-net

# ==========================================
# DEFINISI JARINGAN (NETWORKS)
# ==========================================
networks:
  # be-net (Backend Network): Jaringan luar untuk menghubungkan laptop (host) ke backend Node.js
  be-net:
    driver: bridge
    
  # db-net (Database Network): Jaringan internal/isolasi untuk komunikasi aman antar service database
  db-net:
    driver: bridge

# ==========================================
# DEFINISI PENYIMPANAN FISIK (VOLUMES)
# ==========================================
volumes:
  # Menyiapkan ruang penyimpanan di komputer host untuk database MySQL agar data bersifat persisten
  mysql-data:
```

### Langkah 4: Jalankan docker-compose.yml
Untuk membuat docker image, jalankan skrip ini 
```powershell
docker compose up -d --build
```
dan hasilnya seperti ini nantinya
```powershell
#1 [internal] load local bake definitions
#1 reading from stdin 557B 0.0s done
#1 DONE 0.0s

#2 [internal] load build definition from Dockerfile
#2 transferring dockerfile: 156B done
#2 DONE 0.0s

#3 [internal] load metadata for docker.io/library/node:18-alpine
#3 DONE 1.2s

#4 [internal] load .dockerignore
#4 transferring context: 135B done
#4 DONE 0.0s

#5 [internal] load build context
#5 transferring context: 190B done
#5 DONE 0.0s

#6 [1/5] FROM docker.io/library/node:18-alpine@sha256:8d6421d663b4c28fd3ebc498332f249011d118945588d0a35cb9bc4b8ca09d9e
#6 resolve docker.io/library/node:18-alpine@sha256:8d6421d663b4c28fd3ebc498332f249011d118945588d0a35cb9bc4b8ca09d9e 0.0s done
#6 DONE 0.0s

#7 [4/5] RUN npm install
#7 CACHED

#8 [2/5] WORKDIR /app
#8 CACHED

#9 [3/5] COPY /package*.json ./
#9 CACHED

#10 [5/5] COPY . .
#10 CACHED

#11 exporting to image
#11 exporting layers done
#11 exporting manifest sha256:d9b79543bb1e1085dce2ff2ebb5bf13fe921491fcb838f101218e003787af320 done
#11 exporting config sha256:64398e8eeafa25cca2279ba13fe12cc46befd805fb4cc8c7173f4d96757f3546 done
#11 exporting attestation manifest sha256:2ae85e74986337f597b387363ae89b7843320f69f454722f7fac9dbc33948749 0.0s done
#11 exporting manifest list sha256:0e18eebfb7aa3e457a74ea17ac081a4f7b9371c987896e0888bae8fb69f06a27 0.0s done
#11 naming to docker.io/library/project-mc-1-backend:latest done
#11 unpacking to docker.io/library/project-mc-1-backend:latest done
#11 DONE 0.1s

#12 resolving provenance for metadata file
#12 DONE 0.0s
[+] up 6/6
 ✔ Image project-mc-1-backend     Built                                                                                                                 2.1s
 ✔ Container redis-container      Started                                                                                                               0.7s
 ✔ Container mysql-container      Started                                                                                                               0.7s
 ✔ Container phpmyadmin-app       Recreated                                                                                                             0.1s
 ✔ Container project-app-mc-app   Started                                                                                                               1.0s
 ✔ Container phpmyadmin-dashboard Started                                                                                                               0.5s

What's next:
    Filter, search, and stream logs from all your Compose services
    in one place with Docker Desktop's Logs view. docker-desktop://dashboard/logs
```
Logs 

```powershell
PS C:\Users\user\project-mc-1\project-app-mc> docker container ls      
CONTAINER ID   IMAGE                   COMMAND                  CREATED       STATUS          PORTS                                         NAMES
484a7f0fbf6c   project-mc-1-backend    "docker-entrypoint.s…"   2 hours ago   Up 42 seconds   0.0.0.0:3000->3000/tcp, [::]:3000->3000/tcp   project-app-mc-app
28d57f1a1d07   redis:alpine            "docker-entrypoint.s…"   2 hours ago   Up 43 seconds   6379/tcp                                      redis-container
630d9456efc3   mysql:8                 "docker-entrypoint.s…"   2 hours ago   Up 43 seconds   3306/tcp, 33060/tcp                           mysql-container
4ddec86adbff   phpmyadmin/phpmyadmin   "/docker-entrypoint.…"   2 hours ago   Up 44 seconds   0.0.0.0:8080->80/tcp, [::]:8080->80/tcp       phpmyadmin-dashboard
```

```powershell
PS C:\Users\user\project-mc-1\project-app-mc> docker compose ls
NAME                STATUS              CONFIG FILES
project-mc-1        running(4)          C:\Users\user\project-mc-1\docker-compose.yml
```

```powershell
PS C:\Users\user\project-mc-1> docker network inspect project-mc-1_db-net
[
    {
        "Name": "project-mc-1_db-net",
        "Id": "d3bf2e2e1ecde62249f071c9e49a7d887eb1d9462238a5c0824b3fd0b5f780e4",
        "Created": "2026-05-20T06:31:46.607562877Z",
        "Scope": "local",
        "Driver": "bridge",
        "EnableIPv4": true,
        "EnableIPv6": false,
        "IPAM": {
            "Driver": "default",
            "Options": null,
            "Config": [
                {
                    "Subnet": "172.26.0.0/16",
                    "Gateway": "172.26.0.1"
                }
            ]
        },
        "Internal": false,
        "Attachable": false,
        "Ingress": false,
        "ConfigFrom": {
            "Network": ""
        },
        "ConfigOnly": false,
        "Options": {
            "com.docker.network.enable_ipv4": "true",
            "com.docker.network.enable_ipv6": "false"
        },
        "Labels": {
            "com.docker.compose.config-hash": "6e40bb1fa478272ef634c5e213aeece160ef1b378b092febdfc3933f4b6560b7",
            "com.docker.compose.network": "db-net",
            "com.docker.compose.project": "project-mc-1",
            "com.docker.compose.version": "5.1.3"
        },
        "Containers": {
            "28d57f1a1d07c559af41a5f7315dd8802ad747c9283ff8907af130f55198a25f": {
                "Name": "redis-container",
                "EndpointID": "6dcf9e230c9df3b793bbdd0680382e428eb1614b84ca143187335a7d2caffcdc",
                "MacAddress": "86:8d:3b:bf:9a:b3",
                "IPv4Address": "172.26.0.4/16",
                "IPv6Address": ""
            },
            "484a7f0fbf6ceb5f572025f7c04a400bc68023a6bbb31ed2d344327b0c60fafe": {
                "Name": "project-app-mc-app",
                "EndpointID": "fb28caaad301272e9c33d3f8ba59cff05f24002680219dc1aeea5d412a006f4f",
                "MacAddress": "82:8f:47:01:b9:81",
                "IPv4Address": "172.26.0.5/16",
                "IPv6Address": ""
            },
            "4ddec86adbff14818d200aedb2d43024ec740efce96db2284de7c100bb92ea54": {
                "Name": "phpmyadmin-dashboard",
                "EndpointID": "503bbabe712fd0b3c7b5c1b8ce384220ca9467d961a320e75e800c3c87b0d610",
                "MacAddress": "c6:47:aa:78:ab:7b",
                "IPv4Address": "172.26.0.2/16",
                "IPv6Address": ""
            },
            "630d9456efc31458fb0c50c4ca189ea281abba216453add3bde4f1329d80b091": {
                "Name": "mysql-container",
                "EndpointID": "f5a9fddd39302b0106f1065dde1953272fd90ae7ff200b0ba4ff5516b355f90c",
                "MacAddress": "b2:e8:c4:a7:d1:2e",
                "IPv4Address": "172.26.0.3/16",
                "IPv6Address": ""
            }
        },
        "Status": {
            "IPAM": {
                "Subnets": {
                    "172.26.0.0/16": {
                        "IPsInUse": 7,
                        "DynamicIPsAvailable": 65529
                    }
                }
            }
        }
    }
]


PS C:\Users\user\project-mc-1> docker network inspect project-mc-1_be-net
[
    {
        "Name": "project-mc-1_be-net",
        "Id": "c431163764154aa962fa78cf649fd48edff851b47318a95c83eea10f3616c2b6",
        "Created": "2026-05-20T06:31:46.660039384Z",
        "Scope": "local",
        "Driver": "bridge",
        "EnableIPv4": true,
        "EnableIPv6": false,
        "IPAM": {
            "Driver": "default",
            "Options": null,
            "Config": [
                {
                    "Subnet": "172.27.0.0/16",
                    "Gateway": "172.27.0.1"
                }
            ]
        },
        "Internal": false,
        "Attachable": false,
        "Ingress": false,
        "ConfigFrom": {
            "Network": ""
        },
        "ConfigOnly": false,
        "Options": {
            "com.docker.network.enable_ipv4": "true",
            "com.docker.network.enable_ipv6": "false"
        },
        "Labels": {
            "com.docker.compose.config-hash": "119efcea3422ce63dcd4771a0a62cd7894dcf99ec6f244ee5160ddb8057653f2",
            "com.docker.compose.network": "be-net",
            "com.docker.compose.project": "project-mc-1",
            "com.docker.compose.version": "5.1.3"
        },
        "Containers": {
            "484a7f0fbf6ceb5f572025f7c04a400bc68023a6bbb31ed2d344327b0c60fafe": {
                "Name": "project-app-mc-app",
                "EndpointID": "d920d59397fc324718ee7730313add8721efadbc704d4a82acece8cce09007a9",
                "MacAddress": "b2:06:36:39:2c:dc",
                "IPv4Address": "172.27.0.2/16",
                "IPv6Address": ""
            }
        },
        "Status": {
            "IPAM": {
                "Subnets": {
                    "172.27.0.0/16": {
                        "IPsInUse": 4,
                        "DynamicIPsAvailable": 65532
                    }
                }
            }
        }
    }
]
```
### Langkah 5 : Endpoint Testing

Saya menggunakan postman dalam testing, adapun kriteria testing yang diperlukan


| nama method | Endpoint | URL | Status Yang Diharapkan |
| :--- | :--- | :--- | :--- |
| **GET** | `/users` | `http://localhost:3000/users` | 200 OK |
| **POST** | `/users` | `http://localhost:3000/users` | 201 Created |
| **PUT** | `/users/:id` | `http://localhost:3000/users/:id` | 200 OK |
| **DELETE** | `/users/:id` | `http://localhost:3000/users/:id` | 200 OK |

### Panduan Pengujian API (Postman Lightweight)

Gunakan panduan ini untuk melakukan verifikasi fitur CRUD pada **User Service**. Pastikan kontainer backend sudah berjalan di port **3000**.

---

## 1. Mengambil Semua User (GET)
Digunakan untuk melihat data yang ada di database.
* **Method:** `GET`
* **URL:** `http://localhost:3000/users`
* **Status Diharapkan:** **200 OK**

---
![Gambar GET ](https://drive.google.com/file/d/1GksOWJORrFC8jWhVj708MgWnklnVsPve/view?usp=drive_link)
Alternative link = https://drive.google.com/file/d/1GksOWJORrFC8jWhVj708MgWnklnVsPve/view?usp=drive_link

## 2. Menambah User Baru (POST)
Digunakan untuk memasukkan data nama baru ke sistem.
* **Method:** `POST`
* **URL:** `http://localhost:3000/users`
* **Body:** Pilih `raw` -> `JSON`
* **Payload:**
```json
{
  "name": "User Baru Praktikum"
}
```

![Gambar POST ](https://drive.google.com/file/d/1YBtwvOfeZSg0jrltFdPSuEvyBqSZuRKQ/view?usp=sharing)
Alternative Link = https://drive.google.com/file/d/1YBtwvOfeZSg0jrltFdPSuEvyBqSZuRKQ/view?usp=sharing

### 3. Memperbarui Data User (PUT)
Digunakan untuk mengubah nama user yang sudah ada berdasarkan ID spesifik melalui jaringan `db-net`.

* **Method:** `PUT`
* **URL:** `http://localhost:3000/users/1` *(Ganti angka 1 dengan ID yang ingin diubah)*
* **Tab Body:** Pilih `raw` -> `JSON`
* **Isi Body:**
```json
{
  "name": "Nama User Terupdate"
}
```
![Gambar PUT ](https://drive.google.com/file/d/1lBXE8IHFyvbQkc7p18UVAngUj5tSMAjc/view?usp=sharing)
Alternative Link = https://drive.google.com/file/d/1lBXE8IHFyvbQkc7p18UVAngUj5tSMAjc/view?usp=sharing

### 4. Menghapus User (DELETE)

Digunakan untuk menghapus data user dari database MySQL secara permanen berdasarkan ID yang dipilih.

* **Method:** `DELETE`
* **URL:** `http://localhost:3000/users/1`
  > **Catatan:** Ganti angka `1` dengan ID user yang ingin kamu hapus (cek ID-nya lewat `GET /users`).
* **Langkah Pengujian:**
    1. Masukkan URL di atas.
    2. Pastikan Method adalah **DELETE**.
    3. Klik tombol **Send**.
* **Status Diharapkan:** `200 OK`
* **Verifikasi:** Panggil kembali `GET /users` untuk memastikan data dengan ID tersebut sudah benar-benar hilang dari daftar.

![Gambar DELETE ](https://drive.google.com/file/d/1DAr4tpI2KI6knitXKzG8yYNf1QozJn6G/view?usp=sharing)
Alternative Link = (https://drive.google.com/file/d/1DAr4tpI2KI6knitXKzG8yYNf1QozJn6G/view?usp=sharing
### Langkah 6: push ke docker hub

Tahap ini mencakup pemberian identitas unik (*tagging*) pada *image* lokal dan proses pengunggahan (*pushing*) ke Docker Hub agar *image* tersebut dapat diakses secara publik atau digunakan untuk kebutuhan *deployment*.

#### 6.1 Penamaan Ulang (Tagging) Image
Pemberian tag dilakukan untuk mengaitkan *Image ID* lokal dengan akun repositori di Docker Hub. Berdasarkan hasil build, *Image ID* yang digunakan adalah `ed3e9a2573b6`.

```powershell
# Memberi nama alias (tag) sesuai format: username/nama-repo:tag
docker tag xxx usernamedocker/final-project-docker:latest
```

```powershell
# Memberi nama alias (tag) sesuai format: username/nama-repo:tag
docker tag xxx usernamedocker/final-project-docker:latest
```

#### 6.2 Push ke Docker Hub
Setelah proses tagging selesai, image didorong ke repositori pusat. Docker akan mengunggah setiap layer aplikasi secara efisien.

```powershell
docker push ikchandra/final-project-docker:latest
```
dokumentasi : https://hub.docker.com/repository/docker/ikchandra/final-project-docker/general
dokumentasi : https://drive.google.com/file/d/1yhzShEgd_pDB-sHGu-5zLONDLIcbsn75/view?usp=drive_link
Atau jika ingin dicoba : docker pull ikchandra/final-project-docker:latest
