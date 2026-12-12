import type {Metadata} from 'next';
import './globals.css';
import '@/components/recipe-pricing.css';
export const metadata:Metadata={title:'Hoa Lan — Đặt chậu & tính giá dự kiến',description:'Chọn mẫu theo nhu cầu, tìm chậu lan trong ngân sách hoặc tự thiết kế theo ý thích. Gửi yêu cầu để cửa hàng xác nhận.'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="vi"><head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Noto+Serif:ital,wght@0,400;0,500;0,600;1,400&display=swap" rel="stylesheet"/></head><body>{children}</body></html>;}
