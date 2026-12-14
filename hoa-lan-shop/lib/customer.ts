import {clean,fail} from './errors';
import {contactMethods,paymentMethods,type ContactMethod,type PaymentMethod} from './types';
import {validPhone} from './contact-validation';

export function customerData(input:Record<string,unknown>,futureDate=true,optionalDelivery=false){
 const customer={name:clean(input.name,'Tên người đặt'),phone:clean(input.phone,'Điện thoại',30),email:clean(input.email??'','Email',254,false).toLowerCase(),secondaryPhone:clean(input.secondaryPhone??'','Điện thoại phụ',30,false),recipient:clean(input.recipient??'','Tên người nhận',150,!optionalDelivery),recipientPhone:clean(input.recipientPhone??'','Điện thoại người nhận',30,false),address:clean(input.address??'','Địa chỉ',500,!optionalDelivery),date:clean(input.date??'','Ngày giao',10,!optionalDelivery),deliveryTime:clean(input.deliveryTime??'','Khung giờ giao',100,false),contactMethod:clean(input.contactMethod??'phone','Cách liên hệ',30) as ContactMethod,paymentMethod:clean(input.paymentMethod??'discuss','Cách thanh toán',40) as PaymentMethod,message:clean(input.message??'','Lời thiệp',1000,false),note:clean(input.note??'','Ghi chú',2000,false),source:clean(input.source??'custom','Cấu hình',150),...(optionalDelivery?{deliveryLater:true}:{})};
 for(const [label,value]of [['Số điện thoại',customer.phone],['Số điện thoại phụ',customer.secondaryPhone],['Số điện thoại người nhận',customer.recipientPhone]])if(value&&!validPhone(value))fail(label+' cần có từ 8 đến 15 chữ số.');
 if(customer.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email))fail('Email chưa hợp lệ.');
 if(!Object.hasOwn(contactMethods,customer.contactMethod)||!Object.hasOwn(paymentMethods,customer.paymentMethod))fail('Cách liên hệ hoặc thanh toán không hợp lệ.');
 if(customer.contactMethod==='email'&&!customer.email)fail('Hãy nhập email nếu muốn cửa hàng liên hệ qua email.');
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if((customer.date||!optionalDelivery)&&(!/^\d{4}-\d{2}-\d{2}$/.test(customer.date)||Number.isNaN(Date.parse(customer.date))||new Date(customer.date).toISOString().slice(0,10)!==customer.date||(futureDate&&customer.date<today)))fail('Ngày giao mong muốn không hợp lệ.');
 return customer;
}
