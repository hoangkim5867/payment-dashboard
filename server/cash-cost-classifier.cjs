'use strict';
// Exact browser classifier and Payment label normalization, checked for parity at build.
const {isLabContractCode}=require('./cash-sync-design-fee.cjs');
function paymentAutoClassification(p,currentCategory=''){
    const text=[
        p?.contractName,
        p?.note,
        p?.remark,
        p?.remarks,
        p?.description,
        p?.content,
        p?.costType
    ].filter(Boolean).join(' ');

    const result={category:currentCategory||'Payment',subtype:''};

    // Phí mua hồ sơ mời thầu / hồ sơ đấu thầu -> 其他直接费
    if(/(?:招标|投标)(?:文件|资料).*购买费|(?:购买|购置).*(?:招标|投标)(?:文件|资料)/i.test(text)){
        result.subtype='投标文件购买费';
        if(!currentCategory||/^(?:Payment|其他|其他\/待分类|Chưa phân loại|Khác)$/i.test(currentCategory)){
            result.category='Chi trực tiếp khác';
        }
        return result;
    }

    // Tiền ký quỹ/bảo đảm dự thầu: không phải chi phí, theo dõi như tiền ký quỹ.
    if(/投标保证金|投标押金/i.test(text)){
        result.subtype='投标保证金';
        if(!currentCategory||/^(?:Payment|其他|其他\/待分类|Chưa phân loại|Khác)$/i.test(currentCategory)){
            result.category='Tiền ký quỹ';
        }
        return result;
    }

    // Phí bảo lãnh thuộc chi phí tài chính.
    if(/投标保函.*手续费|投标保函手续费/i.test(text)){
        result.subtype='投标保函手续费';
        if(!currentCategory||/^(?:Payment|其他|其他\/待分类|Chưa phân loại|Khác)$/i.test(currentCategory)){
            result.category='Chi phí tài chính';
        }
        return result;
    }
    if(/履约保函.*手续费|履约保函手续费/i.test(text)){
        result.subtype='履约保函手续费';
        if(!currentCategory||/^(?:Payment|其他|其他\/待分类|Chưa phân loại|Khác)$/i.test(currentCategory)){
            result.category='Chi phí tài chính';
        }
        return result;
    }
    if(/预付款保函.*手续费|预付款保函手续费/i.test(text)){
        result.subtype='预付款保函手续费';
        if(!currentCategory||/^(?:Payment|其他|其他\/待分类|Chưa phân loại|Khác)$/i.test(currentCategory)){
            result.category='Chi phí tài chính';
        }
        return result;
    }

    return result;
}

function paymentCostCategory(p,paymentIndirectWorkspace){
    let cat=String(p.costType||'Payment').trim();

    if(/材料/.test(cat))cat='Vật tư';
    else if(/分包/.test(cat))cat='Thầu phụ';
    else if(/劳务/.test(cat))cat='Nhân công';
    else if(/间接/.test(cat)){
        /*
           The label "间接费" alone is NOT enough.
           Only rows that belong to Payment's indirect-cost workspace
           are classified as Chi phí gián tiếp here.
        */
        cat=paymentIndirectWorkspace
            ? 'Chi phí gián tiếp'
            : 'Payment';
    }
    else if(/机械/.test(cat))cat='Máy móc';
    else if(/其他直接/.test(cat))cat='Chi trực tiếp khác';
    else if(/财务/.test(cat))cat='Chi phí tài chính';

    const autoClass=paymentAutoClassification(p,cat);
    cat=autoClass.category||cat;
    return {category:cat||'Payment',subtype:autoClass.subtype||''};
}

function excelProjectCostBucket(txn){
    const strict=arguments[1]===true;
    const source=String(txn.source||'');
    // Preserve established source-specific rules. Payroll-linked expenses are
    // personnel costs, and LAB outflows retain their existing subcontract rule.
    if(source==='legacy_salary'||source==='payroll'||txn.linkedModule==='payroll')return 'indirect';
    if(txn.direction==='out'&&isLabContractCode(txn.contractNo)&&!txn.isAllocation)return 'subcontract';
    if(source==='history_cash')return 'taxDeposit';

    const norm=v=>String(v??'').normalize('NFKC').normalize('NFD')
        .replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').trim().toLowerCase().replace(/\s+/g,' ');
    const cat=norm(txn.category);
    // Retain the established design correction for generic Payment labels.
    // A known material/financial/subcontract category is never overridden.
    const design=/(?:设计|設計)(?:费用|費用|费|費|服务|服務|合同)|(?:深化|深化施工)设计|(?:phí|chi phí|dịch vụ)\s*thiết\s*kế|(?:phi|chi phi|dich vu)\s*thiet\s*ke|design\s*(?:fees?|services?|consult(?:ancy|ing))/iu;
    const genericPaymentLabel=/^(?:|payment|其他|其他应付款|其他费用|其他\/待分类|待分类|khac|chi phi khac|khoan phai tra khac|chua phan loai)$/.test(cat);
    if(source==='payment'&&genericPaymentLabel&&design.test([txn.contractName,txn.costClassificationText,txn.contractType].filter(Boolean).join(' ')))return 'otherDirect';

    // Explicit accounting category takes precedence over free-text notes,
    // counterparty names and contract descriptions. Keep the existing
    // canonical bucket names, including the dedicated tax/deposit projection.
    const groups=[
        ['material',['Vật tư','Vật tư & thiết bị chính','材料款','主要材料及设备','设备款','设备材料款','Materials','Equipment']],
        ['subcontract',['Thầu phụ','分包款','Subcontract']],
        ['labor',['Nhân công','Nhân công khoán','劳务款','劳务承包款','Labor']],
        ['otherDirect',['Chi trực tiếp khác','其他直接费','其他直接费用','设计费','设计费用','設計費','設計費用','Design fee','Design services','Phí thiết kế','Chi phí thiết kế','Máy móc','Máy móc & thiết bị thi công','机械款','施工机械设备','Vận chuyển & kho bãi','运输及仓储费','运输费','租赁费','QA/QC & đo kiểm','质检及测试费','Bảo hộ lao động / HSE','劳保及安全费','投标文件购买费','Other direct cost']],
        ['indirect',['Chi phí gián tiếp','间接费','Chi hành chính','行政办公费','Lán trại & điều hành công trường','现场临建及管理费','Lương','Lương Việt Nam','Lương Trung Quốc','Lương BCH công trường','Lương khối văn phòng phân bổ','越籍员工工资','中方员工工资','项目管理人员工资','总部人工分摊','工资','实发工资','Thưởng','奖金','Bảo hiểm','Bảo hiểm VN','Bảo hiểm TQ','Bảo hiểm Việt Nam','Bảo hiểm Trung Quốc','越籍员工社保','中方员工社保','越籍保险','中方保险','中国社保','越南社保','社保','保险','Tiền ăn','伙食费','Phí công đoàn','工会经费','Thuế TNCN','Thuế TNCN tạm nộp','个人所得税','预缴个人所得税','Indirect cost','Indirect costs']],
        ['financial',['Chi phí tài chính','Chi phí tài chính khác','Chi phí tài chính & bảo lãnh','财务费用','其他财务费用','财务费用及保函','Phí bảo lãnh','保函手续费','投标保函手续费','履约保函手续费','预付款保函手续费','Phí sử dụng hạn mức tín dụng','授信额度使用费','Phí ngân hàng','银行手续费','Lãi vay','利息','Financial cost']],
        ['taxDeposit',['Thuế nhập khẩu & VAT khâu nhập khẩu','清关税及进口增值税','Thuế GTGT ngoại tỉnh','外省增值税','进口税','进口增值税','Tiền ký quỹ','Tiền ký quỹ dự thầu','投标保证金','Ký quỹ thực hiện','履约保证金','Ký quỹ tạm ứng','预付款保证金','Ký quỹ khác','其他保证金/押金','保证金','Deposit']],
        ['other',['Khoản phải trả khác','其他应付款','Hoàn ứng / hoàn trả','还款/返还','Chi phí khác','其他费用','Khác','其他','Other payables']]
    ];
    const explicit=groups.find(([,labels])=>labels.some(label=>norm(label)===cat));
    if(explicit)return explicit[0];

    // Generic payment stages and services are not accounting buckets.
    // Resolve their contract family before looking at the content.
    const genericContract=['预付款','工程款','服务费','Tạm ứng','Thanh toán công trình','Phí dịch vụ','Advance payment','Construction payment','Service fee'].some(label=>norm(label)===cat);
    if(genericContract){
        const code=String(txn.contractNo||'').normalize('NFKC').toUpperCase();
        const family=[...new Set(Array.from(code.matchAll(/(?:^|[^A-Z0-9])(SUBP|SUPL|LAB|ADM|OTH)(?=$|[^A-Z0-9])/g),m=>m[1]))];
        // Only recognize one unambiguous family; never override known categories.
        const byFamily={SUBP:'subcontract',LAB:'subcontract',SUPL:'material',ADM:'indirect',OTH:'otherDirect'};
        if(family.length===1)return byFamily[family[0]];
    }

    // A category variant still outranks description keywords. Unknown
    // or generic categories alone can fall back to legacy text inference.
    const infer=text=>{
        if(/材料|vat tu/.test(text))return 'material';
        if(/分包|thau phu/.test(text))return 'subcontract';
        if(/劳务|nhan cong/.test(text))return 'labor';
        if(/其他直接|chi truc tiep|设计费|phi thiet ke|chi phi thiet ke/.test(text))return 'otherDirect';
        if(/间接|gian tiep|bao hiem|tien an|cong doan|luong|thue tncn|个人所得税|奖金|工资|伙食费|工会经费|保险|社保/.test(text))return 'indirect';
        if(/财务|tai chinh|bao lanh|授信|han muc|phi ngan hang|银行手续费|保函手续费/.test(text))return 'financial';
        if(/清关|进口税|进口增值税|外省增值税|thue nhap khau|thue gtgt ngoai tinh|ky quy|保证金|deposit/.test(text))return 'taxDeposit';
        return '';
    };
    if(genericContract){
        // For services without a recognized contract code, use the real
        // contract name/transaction content, not the vendor name or IPC.
        const content=norm([txn.contractName,txn.content,txn.costClassificationText,
            source==='payment'?'':txn.description,txn.note,txn.contractType].filter(Boolean).join(' '));
        // Specific service names are stronger signals than incidental words
        // such as materials in a bank guarantee or transport description.
        const specific=[
            ['financial',/保函手续费|银行手续费|财务费用|授信|phi bao lanh|phi ngan hang|lai vay|han muc tin dung/],
            ['otherDirect',/设计|运输|租赁|检测|测试|质检|机械|thiet ke|van chuyen|thue (may|thiet bi)|do kiem|kiem dinh|thi nghiem|bao ho lao dong/],
            ['indirect',/行政办公|现场管理|物业管理|办公费|管理费|chi hanh chinh|van phong|quan ly|lan trai|bao hiem|工资|奖金|伙食费/],
            ['taxDeposit',/进口税|进口增值税|外省增值税|投标保证金|履约保证金|预付款保证金|thue nhap khau|ky quy/]
        ].filter(([,pattern])=>pattern.test(content)).map(([bucket])=>bucket);
        if(specific.length===1)return specific[0];
        if(specific.length>1)return strict?null:'other';
        const inferred=infer(content);
        return inferred||(strict?null:'other');
    }
    return infer(cat)||(strict?null:(infer(norm(txn.description)+' '+norm(txn.contractType))||'other'));
}

module.exports={paymentAutoClassification,paymentCostCategory,excelProjectCostBucket};
