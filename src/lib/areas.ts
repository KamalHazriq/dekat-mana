import { distance, type Point } from './geo'
import { fold } from './places'

/** A part of town, a town or a mall, as posts call it. */
export interface Area extends Point {
  name: string
  /** How far it reaches, in km. 0 for somewhere the directory does not cover. */
  reach: number
  /** The state, or "Klang Valley". '' for another country. */
  state?: string
  /** Outside the Klang Valley and what lies around it. */
  far?: boolean
  /** Other areas with the same name: Bukit Indah is in Johor Bahru and in Ampang. */
  also?: Area[]
}

/** Name=other name:lat,lng,km. The middle and the reach come from the addresses in the open directory. */
const KNOWN = `Kuala Lumpur=KL=Bandar Kuala Lumpur:3.144,101.7,14;Petaling Jaya=PJ:3.115,101.615,8;Shah Alam:3.076,101.524,11;Subang Jaya=Subang:3.065,101.588,6;Klang:3.02,101.443,11;Ampang:3.15,101.752,5
Ampang Hilir:3.158,101.732,2;Bandar Baru Bangi=BBB:2.96,101.763,4;Bangi:2.953,101.769,7;Bandar Sunway=Sunway:3.071,101.607,3;Bandar Tun Razak:3.089,101.719,2;Bandar Utama:3.148,101.616,2;Bangsar South:3.111,101.666,1;Bangsar:3.129,101.671,2.5
Banting:2.813,101.502,16;Batu Caves:3.24,101.675,4;Brickfields:3.133,101.687,1;Bukit Bintang:3.147,101.71,1.3;Bukit Damansara=Damansara Heights:3.149,101.663,2;Bukit Jalil:3.052,101.672,2.5;Bukit Tinggi Klang:3.003,101.441,3;Changkat:3.147,101.708,1
Cheras:3.06,101.755,7;Chow Kit:3.166,101.698,1;Cyberjaya:2.922,101.651,3;Damansara Jaya:3.127,101.617,1;Damansara Perdana:3.166,101.608,1.2;Damansara Uptown=Damansara Utama=Uptown Damansara:3.136,101.622,1.2;Damansara Damai:3.196,101.592,1.2;Damansara:3.148,101.613,7
Denai Alam:3.161,101.513,2;Dengkil:2.897,101.711,9;Desa ParkCity=Desa Park City:3.187,101.628,1.5;Desa Petaling:3.083,101.706,2;Setia Alam:3.108,101.459,3;Gombak:3.237,101.714,5;Glenmarie:3.089,101.563,3;Jalan Alor:3.145,101.708,1;Jalan Ipoh:3.195,101.68,4
Old Klang Road=Jalan Klang Lama:3.09,101.676,3.5;Kajang:2.99,101.79,8;Kampung Baru=Kg Baru:3.164,101.706,1.3;Kelana Jaya:3.104,101.598,2;Kepong:3.211,101.633,3.5;Keramat:3.166,101.736,2.5;Kinrara=Bandar Kinrara:3.05,101.646,3;KLCC:3.157,101.713,1
Kota Damansara=KD:3.156,101.585,2.5;Kota Kemuning:3.002,101.538,3;Kuala Selangor:3.332,101.259,19;Kuchai Lama:3.09,101.687,2;Mahkota Cheras:3.054,101.788,1.5;Maluri:3.127,101.728,1.5;Taman Melawati=Melawati=Wangsa Melawati:3.208,101.749,3;Mont Kiara=Montkiara:3.168,101.653,1.6
Mutiara Damansara:3.159,101.612,1.4;Nilai:2.817,101.79,5;OUG:3.069,101.658,2.3;Pandan Indah:3.129,101.754,2.5;Pandan Jaya:3.135,101.741,1.5;Petaling Street=Chinatown KL:3.143,101.698,1;Port Dickson=PD:2.52,101.8,15;Puchong Jaya:3.045,101.622,2;Puchong:3.024,101.618,6;Pudu:3.137,101.713,2.5
Puncak Alam:3.233,101.445,4.5;Putra Heights:2.994,101.573,2.5;Putrajaya:2.939,101.695,5;Rawang:3.314,101.554,10;Segambut:3.184,101.674,3;Selayang:3.243,101.656,3;Semenyih:2.947,101.844,8;Sentul:3.189,101.691,2.5;Sepang:2.755,101.704,15;Seremban:2.723,101.937,7;Seri Kembangan=Sri Kembangan:3.015,101.698,5;Serdang:3.01,101.709,5
Setapak:3.202,101.721,3.5;Setiawangsa:3.178,101.743,2;Sri Hartamas=Desa Sri Hartamas=Hartamas:3.162,101.651,1.5;Sri Petaling=Seri Petaling:3.069,101.692,2;SS2=SS 2:3.118,101.622,1.2;SS15=SS 15:3.076,101.588,1;Sungai Besi=Sg Besi:3.07,101.711,5;Sungai Buloh=Sg Buloh:3.21,101.561,8;Sungai Long=Sg Long:3.041,101.793,2.5;Taman Connaught:3.081,101.737,1.2
Taman Desa:3.1,101.684,1.5;Taman Midah:3.101,101.732,1.5;TTDI=Taman Tun Dr Ismail=Taman Tun:3.138,101.629,2;Titiwangsa:3.179,101.703,1.5;USJ:3.048,101.585,3;Wangsa Maju:3.2,101.735,2.3;Genting Highlands=Genting:3.424,101.792,5;Bentong:3.45,101.88,15;Hulu Langat:3.116,101.819,11;Ulu Yam:3.432,101.648,4;Kapar:3.1,101.41,9
Meru:3.129,101.44,6;Port Klang=Pelabuhan Klang:3.005,101.408,6;Ara Damansara:3.117,101.581,2;Tropicana:3.14,101.595,3;Janda Baik:3.33,101.846,4.5;Equine Park:2.995,101.675,1.5;Balakong:3.025,101.747,3;Pantai Dalam:3.097,101.669,1.8;Kerinchi:3.112,101.665,1;Salak South=Salak Selatan:3.09,101.704,2;KL Sentral=Nu Sentral:3.134,101.687,0.7
Sunway Pyramid:3.072,101.607,0.6;Mid Valley=Midvalley=Mid Valley Megamall:3.118,101.677,0.6;Pavilion Bukit Jalil:3.05,101.671,0.7;Pavilion KL=Pavilion Kuala Lumpur:3.149,101.713,0.7;TRX=The Exchange TRX:3.143,101.718,0.8;Suria KLCC:3.157,101.712,0.6;1 Utama=One Utama=1Utama:3.149,101.616,0.8;The Curve:3.157,101.611,0.7;IOI City Mall:2.97,101.714,0.8;IOI Mall Puchong=IOI Mall:3.046,101.618,0.8
Publika:3.171,101.666,0.7;Lalaport=LaLaport BBCC:3.14,101.708,0.6;Sunway Velocity:3.128,101.724,0.7;The Gardens Mall:3.119,101.676,0.6;Paradigm Mall:3.105,101.596,0.6;Setia City Mall:3.11,101.46,0.7;Jaya One:3.118,101.636,0.6;Bangsar Village:3.13,101.671,0.6;Berjaya Times Square=Times Square:3.142,101.71,0.6;The Starling=Starling Mall:3.135,101.623,0.6
Empire Subang:3.082,101.583,0.6;Subang Parade:3.082,101.586,0.6;Central i-City=i-City:3.063,101.482,0.9;MyTown=MyTOWN Cheras:3.134,101.723,0.7;Eko Cheras:3.094,101.739,0.7;KL East Mall:3.225,101.73,0.7;Avenue K:3.159,101.714,0.6;Tropicana Gardens:3.149,101.595,0.7;KLIA:2.755,101.697,8;Bandar Puteri=Bandar Puteri Puchong:3.024,101.616,2;Jinjang:3.212,101.659,1.6
Dang Wangi:3.156,101.7,0.8;Masjid India:3.152,101.697,0.9;Imbi:3.144,101.714,1;Elmina:3.181,101.51,4;Bandar Botanic:2.99,101.445,2.5;Taman Paramount:3.107,101.623,1.2;Seapark=Sea Park:3.111,101.622,1;Jalan Gasing:3.1,101.65,1.8;Seksyen 7 Shah Alam:3.07,101.488,2`

/** The rest of Malaysia, made in the same way, each state before its towns. A name that stands here twice, or above as well, is in two places. Words that mean something else as well, such as kuah, damai and pekan, are left out. */
const REST = `Penang=Pulau Pinang=Pinang:5.36,100.4,30;George Town=Georgetown:5.417,100.325,4;Butterworth:5.43,100.384,5;Bayan Lepas:5.327,100.284,4;Batu Ferringhi=Batu Feringghi=Batu Feringgi=Batu Ferringi:5.475,100.251,2;Tanjung Bungah=Tanjong Bungah:5.464,100.289,2;Tanjung Tokong=Tanjong Tokong:5.453,100.306,1.5;Gurney Drive=Gurney=Persiaran Gurney:5.437,100.31,1.2
Gurney Plaza:5.438,100.31,0.6;Pulau Tikus:5.431,100.312,1.2;Air Itam=Ayer Itam=Air Hitam:5.398,100.284,2;Jelutong:5.397,100.313,1.7;Gelugor:5.366,100.305,2;Bayan Baru:5.326,100.286,1.5;Balik Pulau:5.352,100.218,5;Teluk Bahang=Telok Bahang:5.458,100.214,2;Seberang Jaya:5.397,100.4,1.5;Bukit Mertajam:5.347,100.461,6;Perai=Prai:5.384,100.398,4
Simpang Ampat=Simpang Empat:5.273,100.469,5;Nibong Tebal:5.167,100.48,5;Kepala Batas:5.517,100.439,4.5;Batu Kawan:5.25,100.437,5;Sungai Ara:5.326,100.271,1.5;Relau:5.333,100.279,2;Queensbay=Queensbay Mall:5.334,100.307,0.7;Sungai Nibong:5.337,100.298,1.5;Bukit Jambul:5.336,100.29,1.2;Batu Maung:5.285,100.281,2;Permatang Pauh:5.392,100.418,3.5;Raja Uda:5.424,100.383,2
Farlim:5.396,100.286,1.2;Penang Hill=Bukit Bendera:5.42,100.27,2.5;Sunway Carnival=Sunway:5.399,100.398,0.8;Design Village:5.244,100.437,0.6;Auto City:5.338,100.429,0.8;Chulia Street:5.419,100.336,0.8;Armenian Street:5.415,100.338,0.6;Straits Quay:5.458,100.313,0.6;Komtar:5.415,100.33,0.6;Tasek Gelugor:5.483,100.492,4.5;Times Square:5.412,100.325,0.6;Bukit Tinggi:5.35,100.48,2.5
Johor:1.95,103.3,115;Johor Bahru=JB=Johor Baru:1.503,103.755,13;Skudai:1.523,103.652,5;Tebrau:1.558,103.77,4.5;Iskandar Puteri=Nusajaya:1.46,103.636,7;Masai:1.497,103.843,4;Kulai:1.652,103.608,6;Pasir Gudang:1.483,103.916,5.5;Ulu Tiram:1.578,103.807,4;Senai:1.612,103.648,4;Gelang Patah:1.448,103.587,6;Mount Austin=Taman Mount Austin=Austin Heights:1.56,103.779,2;Bukit Indah:1.481,103.656,1.8
Taman Molek:1.528,103.792,1.3;Permas Jaya=Bandar Baru Permas Jaya:1.496,103.816,2;Taman Pelangi:1.482,103.773,1.5;Larkin:1.497,103.743,1.8;Johor Jaya=Taman Johor Jaya:1.541,103.803,2;Setia Tropika:1.546,103.713,1;Desa Tebrau:1.55,103.795,1.3;Eco Botanic:1.44,103.618,1;Puteri Harbour:1.417,103.657,1;Danga Bay:1.481,103.723,2;Medini:1.42,103.633,2.5;Taman Universiti:1.542,103.629,1.5
Mutiara Rini:1.516,103.635,2;Taman Daya:1.545,103.763,2;Kempas:1.535,103.712,4;Tampoi:1.505,103.707,4;Stulang:1.473,103.78,2;City Square JB=JB City Square:1.462,103.764,0.6;KSL=KSL City:1.486,103.762,0.7;Mid Valley Southkey=Southkey=Mid Valley=Midvalley:1.501,103.777,0.8;Paradigm Mall:1.516,103.686,0.6;Kota Tinggi:1.729,103.9,9;Taman Sutera Utama=Sutera Mall:1.517,103.671,1
Bandar Dato Onn:1.562,103.735,2;Taman Perling=Perling:1.495,103.683,2;Impian Emas:1.542,103.684,1.5;Horizon Hills:1.45,103.639,2.5;Seri Alam=Bandar Seri Alam:1.501,103.87,3;Setia Indah=Taman Setia Indah:1.572,103.758,1.3;Plentong:1.522,103.815,4;Toppen:1.553,103.798,0.7;Nusa Bestari:1.495,103.656,2;Kangkar Pulai:1.558,103.585,2.5
Batu Pahat=BP:1.859,102.94,6;Muar:2.048,102.577,5;Kluang:2.032,103.321,6;Segamat:2.507,102.823,6;Mersing:2.431,103.837,6;Pontian:1.49,103.392,9;Tangkak:2.27,102.541,4;Yong Peng:2.012,103.067,3;Desaru:1.565,104.253,7;Parit Raja:1.861,103.106,5;Ayer Hitam=Air Hitam:1.918,103.181,4;Labis:2.392,103.02,5;Simpang Renggam:1.826,103.31,6;Pengerang:1.38,104.2,10;Pagoh:2.144,102.738,7;Endau:2.654,103.622,4
Perak:4.7,100.95,105;Ipoh:4.598,101.09,9;Taiping:4.851,100.741,5;Sitiawan:4.211,100.693,6;Lumut:4.225,100.635,6;Pangkor=Pulau Pangkor:4.225,100.56,5;Teluk Intan:4.017,101.021,4;Kampar:4.326,101.147,5;Batu Gajah:4.473,101.042,5;Kuala Kangsar:4.772,100.94,5;Seri Manjung=Manjung:4.202,100.668,4;Parit Buntar:5.121,100.486,3;Tanjung Malim=Tanjong Malim:3.69,101.52,6;Tapah:4.198,101.276,7
Bidor:4.112,101.287,4;Gopeng:4.474,101.16,5;Sungai Siput:4.82,101.086,4;Gerik:5.432,101.131,5;Bercham:4.632,101.13,2;Menglembu:4.577,101.056,3;Ipoh Garden:4.611,101.119,1.6;Tambun:4.617,101.141,3;Chemor:4.704,101.12,5;Simpang Pulai:4.533,101.126,2;Pasir Pinji:4.579,101.085,1;Greentown:4.6,101.095,0.8;Meru Raya=Bandar Meru Raya=Meru:4.671,101.077,2.3;Falim:4.582,101.061,1.2;Jelapang:4.638,101.064,3
Gunung Rapat:4.573,101.117,1.3;Kamunting:4.891,100.73,3;Bagan Serai:5.013,100.534,5;Slim River:3.834,101.402,5;Lenggong:5.111,100.969,6;Concubine Lane:4.596,101.079,0.5;Sunway City Ipoh=Sunway:4.624,101.151,1.2;Silibin:4.611,101.058,1.5;Kuala Sepetang:4.838,100.635,4;Seri Iskandar=Bandar Seri Iskandar:4.356,100.97,3;Ipoh Parade:4.596,101.09,0.6;Klebang:4.684,101.121,2.3
Melaka=Malacca:2.23,102.25,16;Ayer Keroh=Air Keroh:2.267,102.291,4;Jonker Street=Jonker=Jonker Walk:2.197,102.247,0.7;Batu Berendam:2.252,102.244,3;Klebang:2.213,102.2,3;Bukit Beruang:2.246,102.276,1.5;Melaka Raya=Taman Melaka Raya:2.186,102.259,1;Alor Gajah:2.384,102.214,9;Jasin:2.305,102.427,5;Masjid Tanah:2.352,102.109,4;Merlimau:2.15,102.428,4;Tanjung Kling=Tanjong Kling=Tanjung Keling:2.229,102.157,3
Kota Laksamana:2.195,102.242,1;Bukit Baru:2.24,102.275,2.5;Durian Tunggal:2.31,102.28,5;Ujong Pasir:2.188,102.27,1;Dataran Pahlawan:2.19,102.251,0.6;Mahkota Parade:2.189,102.25,0.6;Portuguese Settlement:2.183,102.267,0.6
Kedah:5.95,100.55,75;Alor Setar=Alor Star:6.123,100.366,6;Sungai Petani:5.649,100.501,6;Kulim:5.372,100.553,4;Jitra:6.263,100.42,4;Langkawi=Pulau Langkawi:6.34,99.79,17;Pantai Cenang=Cenang:6.293,99.727,1.8;Pantai Tengah:6.281,99.733,1.5;Changlun:6.435,100.43,5;Baling:5.675,100.917,5;Kuala Kedah:6.105,100.292,3;Pendang:5.99,100.49,8;Sintok:6.45,100.5,5;Lunas:5.429,100.538,3.5;Serdang:5.21,100.612,3
Padang Serai:5.513,100.545,3;Perlis:6.5,100.22,25;Kangar:6.44,100.194,5;Arau:6.43,100.273,4;Padang Besar:6.66,100.319,5;Kuala Perlis:6.398,100.136,3
Kelantan:5.5,102,95;Kota Bharu=Kota Baru=KB:6.125,102.242,5;Kubang Kerian:6.1,102.28,4;Wakaf Che Yeh:6.087,102.238,2;Pasir Mas:6.044,102.143,6;Tumpat:6.199,102.163,6;Bachok:6.056,102.398,8;Pasir Puteh:5.836,102.402,6;Machang:5.766,102.218,6;Tanah Merah:5.812,102.147,5;Kuala Krai:5.537,102.201,7;Gua Musang:4.873,101.963,7;Ketereh:5.931,102.246,4;Wakaf Baharu=Wakaf Bharu:6.12,102.209,3;Pengkalan Chepa:6.159,102.281,4.5
Pantai Cahaya Bulan=PCB:6.19,102.272,2.5;Rantau Panjang:6.012,101.981,5;Terengganu=Ganu:5,103,100;Kuala Terengganu=KT:5.332,103.137,6;Kuala Nerus:5.367,103.098,5;Dungun=Kuala Dungun:4.759,103.418,6;Kemaman:4.237,103.421,10;Chukai=Cukai:4.23,103.421,3.5;Besut=Kuala Besut:5.79,102.55,9;Jerteh:5.736,102.495,5;Marang:5.207,103.199,9;Setiu:5.57,102.8,14;Kerteh=Kertih:4.503,103.443,6;Paka:4.627,103.438,4
Redang=Pulau Redang:5.773,103.033,5;Perhentian=Pulau Perhentian:5.91,102.74,5;Batu Buruk=Batu Burok:5.316,103.154,1.8;Gong Badak:5.39,103.084,3.5;Kuala Berang:5.073,103.012,5;Seberang Takir:5.362,103.122,2;Kijal:4.35,103.464,5;Tasik Kenyir=Kenyir:5.1,102.8,25
Pahang:3.75,102.6,125;Kuantan:3.814,103.324,10;Temerloh:3.451,102.42,8;Mentakab:3.483,102.348,3;Raub:3.796,101.857,5;Jerantut:3.937,102.366,6;Cherating:4.126,103.394,4.5;Maran:3.585,102.783,8;Rompin=Kuala Rompin:2.8,103.485,8;Tioman=Pulau Tioman:2.8,104.16,11;Kuala Lipis:4.185,102.053,4;Cameron Highlands=Cameron:4.48,101.385,12;Tanah Rata:4.48,101.381,2;Brinchang:4.495,101.389,2.5;Ringlet:4.417,101.386,3.5
Bukit Fraser=Fraser Hill=Frasers Hill=Fraser s Hill:3.71,101.74,4;Triang:3.251,102.423,8;Gambang:3.707,103.1,6;Teluk Cempedak=Telok Cempedak:3.813,103.371,1;Beserah:3.86,103.366,2.5;Balok:3.927,103.367,4;Indera Mahkota:3.826,103.301,2.5;Gebeng:3.975,103.372,3;Bukit Tinggi=Berjaya Hills:3.37,101.83,4.5;Karak:3.415,102.035,5;Muadzam Shah:3.067,103.078,4;Jengka=Bandar Jengka:3.76,102.547,11
East Coast Mall=ECM:3.818,103.326,0.6;Kuala Tahan=Taman Negara:4.383,102.403,4;Sungai Lembing:3.912,103.03,4
Negeri Sembilan=Negri Sembilan=N9:2.75,102.2,52;Kuala Pilah:2.739,102.248,5;Bahau:2.808,102.399,4;Tampin:2.475,102.231,3;Rembau:2.589,102.096,6;Seremban 2:2.694,101.909,2;Senawang:2.703,101.987,2;Mantin:2.823,101.895,4;Jelebu=Kuala Klawang:2.94,102.07,7;Lukut:2.568,101.828,2.5;Teluk Kemang=Telok Kemang:2.459,101.856,2
Sabah:5.4,117,200;Kota Kinabalu=KK:5.976,116.086,9;Penampang:5.924,116.092,4;Likas:5.992,116.107,2.5;Inanam:5.993,116.134,2.5;Tanjung Aru:5.954,116.053,2;Putatan:5.892,116.05,2.5;Papar:5.734,115.936,8;Tuaran:6.172,116.222,8;Sandakan:5.858,118.072,8;Tawau:4.256,117.897,8;Lahad Datu:5.028,118.323,7;Semporna:4.478,118.61,6;Kundasang:5.99,116.576,5;Ranau:5.967,116.664,11;Keningau:5.338,116.155,7
Beaufort:5.346,115.74,9;Kudat:6.883,116.847,14;Kota Belud:6.356,116.431,12;Kota Marudu:6.495,116.767,8;Tenom:5.122,115.943,5;Sipitang:5.077,115.55,5;Luyang:5.959,116.091,2;Gaya Street:5.983,116.077,0.7;Donggongon:5.912,116.103,1.5;Kepayan:5.931,116.069,2;Menggatal:6.025,116.155,3;Asia City:5.976,116.073,0.6;Imago=Imago Mall:5.971,116.066,0.6;Kunak:4.684,118.245,5;Sepilok:5.867,117.949,3
Karamunsing:5.971,116.075,0.7;Tamparuli:6.136,116.269,3;Tambunan:5.67,116.365,9;Bundusan:5.933,116.098,2.5;Labuan:5.3,115.23,11
Sarawak:2.8,112.8,420;Kuching:1.543,110.347,9;Miri:4.4,113.994,10;Sibu:2.294,111.84,7;Bintulu:3.193,113.054,8;Kota Samarahan=Samarahan:1.456,110.42,7;Serian:1.169,110.567,9;Sri Aman:1.236,111.462,5;Sarikei:2.13,111.522,5;Kapit:2.012,112.938,4;Mukah:2.894,112.092,5;Limbang:4.755,115.009,4;Lawas:4.86,115.407,4;Padungan:1.556,110.356,0.8;Santubong:1.735,110.32,4;Damai Beach:1.75,110.315,2;Petra Jaya:1.578,110.343,5
Siburan:1.388,110.392,8;Lundu:1.673,109.853,9;Batu Kawah=Batu Kawa:1.514,110.308,2.5;Tabuan Jaya:1.527,110.376,1.6;BDC:1.508,110.361,1.3;Satok:1.553,110.335,1.2;Stutong:1.507,110.372,2;Kenyalang Park=Kenyalang:1.538,110.362,1;Lutong:4.471,114.011,2.8;Senadin:4.5,114.023,3.5;Saradise:1.505,110.361,0.8;Vivacity=Vivacity Megamall:1.527,110.369,0.6;Permyjaya=Permy Jaya:4.452,114.039,2.5;Marudi:4.179,114.322,3
Selangor:3.2,101.5,70;Sekinchan=Pantai Redang:3.507,101.1,3.5;Sabak Bernam:3.768,100.983,4;Sungai Besar:3.673,100.988,4;Bukit Indah:3.153,101.775,1;Bukit Tinggi:3.003,101.441,3`

/** Often named in posts, and in another country. A shop of the same name near home is another one. */
const AWAY = `Singapore=Singapura;Thailand=Bangkok=Phuket=Krabi=Hatyai=Hat Yai=Chiang Mai=Pattaya;Indonesia=Bali=Jakarta=Bandung=Medan=Yogyakarta=Surabaya=Lombok;Japan=Jepun=Tokyo=Osaka=Kyoto=Hokkaido=Sapporo=Fukuoka;Korea=Seoul=Busan=Jeju;Taiwan=Taipei;China=Shanghai=Beijing=Guangzhou=Chongqing=Hong Kong=Hongkong=Macau;Vietnam=Hanoi=Da Nang=Danang=Ho Chi Minh=Saigon;Turkey=Istanbul=Dubai=London=Paris=Melbourne=Sydney=Perth=Mecca=Makkah=Madinah`

/** From here on it is a state, or an area as wide as one. It only says more or less where. */
const WIDE = 22
const KLANG_VALLEY: Point = { lat: 3.1, lng: 101.6 }
/** What the Klang Valley's own file covers, more or less. */
export const isHome = (p: Point) => distance(p, KLANG_VALLEY) < 75_000

const plain = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const squash = (s: string) => plain(s).replace(/ /g, '')
/** Towns of the first list that are in another state. */
const BEYOND: Record<string, string> = { Seremban: 'Negeri Sembilan', Nilai: 'Negeri Sembilan', 'Port Dickson': 'Negeri Sembilan', 'Genting Highlands': 'Pahang', Bentong: 'Pahang', 'Janda Baik': 'Pahang' }
const byName = new Map<string, Area>()
/** Every one once, for looking through. */
const EVERY: { area: Area; names: string[] }[] = []
let state = ''
for (const [list, rest] of [[KNOWN, false], [REST, true]] as const) for (const one of list.split(/[;\n]/)) {
  const [names, at] = one.split(':')
  const [lat, lng, reach] = at.split(',').map(Number)
  const all = names.split('=')
  if (rest && (reach >= WIDE || all[0] === 'Melaka')) state = all[0]
  const area: Area = { name: all[0], lat, lng, reach, state: rest ? state : (BEYOND[all[0]] ?? 'Klang Valley'), ...(rest && !isHome({ lat, lng }) ? { far: true } : {}) }
  EVERY.push({ area, names: all.map(plain) })
  for (const n of all) {
    const there = byName.get(plain(n))
    byName.set(plain(n), there ? { ...there, also: [...(there.also ?? []), area] } : area)
  }
}
for (const one of AWAY.split(/[;\n]/)) for (const n of one.split('=')) if (!byName.has(plain(n))) byName.set(plain(n), { name: n, lat: 0, lng: 0, reach: 0 })

const SQUASHED = new Set([...byName.keys()].map((n) => n.replace(/ /g, '')))

const LONGEST = 5
const ROAD = /^(?:jalan|jln|jl|lorong|lebuh|lebuhraya|persiaran)$/
/** The area that begins at a word, the longest name first, and how many words it takes. */
export function areaAt(words: string[], from: number): { area: Area; n: number } | null {
  for (let n = Math.min(LONGEST, words.length - from); n > 0; n--) {
    const area = byName.get(words.slice(from, from + n).join(' '))
    // Jalan Kuching is a road in Kuala Lumpur.
    if (area && !(area.far && ROAD.test(words[from - 1] ?? ''))) return { area, n }
  }
  return null
}

/** Every area that a text names, once each, in its order. Hashtags such as #cafecheras count too. */
export function areasIn(text: string): Area[] {
  const out: Area[] = []
  const add = (a: Area) => void (out.some((o) => o.name === a.name) || out.push(a))
  const words = plain(text.replace(/#\S+/g, ' ')).split(' ')
  for (let i = 0; i < words.length; ) {
    const hit = areaAt(words, i)
    if (hit) add(hit.area)
    i += hit?.n ?? 1
  }
  for (const m of text.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const tag = squash(m[1])
    let best: { area: Area; long: number } | null = null
    for (const [name, area] of byName) {
      const s = name.replace(/ /g, '')
      // A short name has to be the whole tag, or "#klcafe" and "#pjeats" would be missed and "#makan" would hold one.
      if (!(s.length >= 5 ? tag.includes(s) : tag === s || (s.length === 2 && /^(kl|pj|jb)(cafe|food|eats?|foodie)/.test(tag) && tag.startsWith(s)))) continue
      if (s.length > (best?.long ?? 0)) best = { area, long: s.length }
    }
    // #klfoodie is put under posts from everywhere around.
    if (best && best.area.name !== 'Kuala Lumpur') add(best.area)
  }
  return out
}

/** Whether a spot can be in an area. The edges of an area are soft. */
export const inArea = (p: Point, a: Area) => a.reach > 0 && distance(p, a) / 1000 <= a.reach * 1.15 + 1
export const isAway = (a: Area) => a.reach === 0
/** Whether a name is only the name of an area. */
export const isAreaName = (name: string) => byName.has(plain(name)) || SQUASHED.has(squash(name))

/** Names that many towns have a part called: every one of them has a Taman Desa. */
const ANYWHERE = /^(?:taman|bukit|kampung|kg|bandar|desa|seri|sri|sungai|sg|pandan|pantai|setia|mutiara|seksyen|section|ss ?\d)\b/i
/** As far as somebody goes on an ordinary day, in metres. An area this near is the one that is meant. */
export const A_DAY = 60_000
export const isWide = (a: Area) => a.reach >= WIDE

/**
 * Which of several areas with one name is meant. What else the text says about where decides, and then what is near the person.
 * Null when nothing does, or when the text is about a town far away from the only one that is known.
 */
export function whichArea(a: Area, all: Area[], near: Point | null): Area | null {
  if (isAway(a)) return a
  const some = [a, ...(a.also ?? [])]
  const loose = some.length > 1 || (a.reach < 8 && ANYWHERE.test(a.name))
  if (!loose) return a
  const gap = (x: Area, y: Area) => Math.max(0, distance(x, y) - (x.reach + y.reach) * 1000)
  const others = all.filter((o) => o.name !== a.name && !o.also && !isAway(o) && !(o.reach < 8 && ANYWHERE.test(o.name)))
  // A town says more than its state.
  const towns = others.filter((o) => !isWide(o))
  const by = towns.length ? towns : others
  if (by.length) {
    const fit = some.filter((x) => by.some((o) => gap(x, o) < 15_000))
    if (fit.length) return near ? fit.reduce((x, y) => (distance(near, y) < distance(near, x) ? y : x)) : fit[0]
    return some.length > 1 || by.every((o) => gap(a, o) > A_DAY) ? null : a
  }
  const close = some.filter((x) => (near ? distance(near, x) < A_DAY + x.reach * 1000 : isHome(x)))
  return close.length === 1 ? close[0] : null
}

/** Where to have the directory for, to look in an area. A state is too big for all of it, so its towns with the most places stand for it. */
const TOWNS: Record<string, string[]> = {
  Penang: ['George Town'], Johor: ['Johor Bahru', 'Batu Pahat'], Perak: ['Ipoh', 'Taiping'], Kedah: ['Alor Setar', 'Sungai Petani'], Perlis: ['Kangar'], Kelantan: ['Kota Bharu'], Terengganu: ['Kuala Terengganu', 'Dungun'],
  Pahang: ['Kuantan', 'Temerloh'], 'Negeri Sembilan': ['Seremban'], Sabah: ['Kota Kinabalu'], Sarawak: ['Kuching'], Selangor: ['Shah Alam', 'Petaling Jaya', 'Klang'],
}
export const looksIn = (a: Area): Point[] => (isAway(a) ? [] : (TOWNS[a.name]?.map((n) => byName.get(plain(n))!) ?? [a]))

export interface Town extends Point {
  name: string
  /** To tell two of one name apart: a state, or "Klang Valley". */
  state: string
}
/** Towns and parts of town that begin with what was typed, the bigger ones first. A state gives its biggest towns. Nothing is asked of anybody. */
export function townsKnown(query: string, limit = 6): Town[] {
  const q = plain(query)
  if (q.length < 2) return []
  const hits = EVERY.flatMap(({ area, names }) => {
    const exact = names.includes(q)
    // A mall is not a town. "baharu" finds no town by its second word until it is long enough to mean something.
    if (area.reach < 1 || !(exact || names.some((n) => n.startsWith(q) || (q.length > 3 && n.includes(` ${q}`))))) return []
    const score = (exact ? 0 : names[0].startsWith(q) ? 100 : 200) - Math.min(area.reach, 20)
    return (isWide(area) ? (TOWNS[area.name] ?? []).map((n) => byName.get(plain(n))!) : [area]).map((a, i) => ({ a, score: score + i * 0.1 }))
  }).sort((x, y) => x.score - y.score).map((h) => h.a)
  return [...new Map(hits.map((a) => [`${a.name} ${a.lat}`, a])).values()].slice(0, limit).map((a) => ({ name: a.name, state: a.state ?? '', lat: a.lat, lng: a.lng }))
}
