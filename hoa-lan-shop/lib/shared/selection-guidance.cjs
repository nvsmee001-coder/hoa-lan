(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LanSelectionGuidance=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const defaults={chau:'Mỗi chậu lan chọn một chậu hoặc bình. Đế bắt buộc sẽ được thêm cùng chậu.',lan:'Chọn hoa chính và nhập số lượng theo đúng đơn vị ghi trên sản phẩm. Cửa hàng sẽ trao đổi cách sắp xếp.',go:'Gỗ, lũa dùng để tạo dáng và đỡ cây. Bạn có thể bỏ qua nếu không cần.',decor:'Chọn cây lá phụ, decor hoặc combo phù hợp. Đọc mô tả để biết một phần hoặc một bộ gồm những gì.'};
 function guideFor(settings,group){const value=settings?.selectionGuides?.[group];return typeof value==='string'?value:defaults[group]||'';}
 return {defaults,guideFor};
});
