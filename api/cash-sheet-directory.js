'use strict';
// Read-only directory; links are never included in publicly served site assets.
// Use the same pinned Firebase owner identity as the production cash-sync API.
const {readConfig}=require('../server/cash-sync-guard.cjs');
const {handleDirectory}=require('../server/cash-directory-access.cjs');
const projects=Object.freeze([
  {
    "project": "289",
    "url": "https://docs.google.com/spreadsheets/d/1XuoyNZwkNOfu2Pg2hbJrSpTsk_oO6nuFub8oGRzAKqA/edit?usp=drivesdk"
  },
  {
    "project": "ADVANCE",
    "url": "https://docs.google.com/spreadsheets/d/1cOCMgFupF7jahnR62i5zIBKw7Bn5XaZS4s9DvijXsTQ/edit?usp=drivesdk"
  },
  {
    "project": "C13B",
    "url": "https://docs.google.com/spreadsheets/d/1G-vQhvfwAMdHSVzLzF6yctPdLVfb_URbMmemArUH07Q/edit?usp=drivesdk"
  },
  {
    "project": "C17-2",
    "url": "https://docs.google.com/spreadsheets/d/1mNzUzyQxtxMRrTJuSSAqF4oosrTUlMpYwx44SbICa3A/edit?usp=drivesdk"
  },
  {
    "project": "CAPITAL PLACE",
    "url": "https://docs.google.com/spreadsheets/d/1iViFAffIZ_8pBlXhAioD-KBFjmGjK8zwpFE2LELVxvo/edit?usp=drivesdk"
  },
  {
    "project": "CHAOMED",
    "url": "https://docs.google.com/spreadsheets/d/1DLdvNzzi0F3Co53GDlYkJljPnQUJ0a4rp_0ZQ5tssXE/edit?usp=drivesdk"
  },
  {
    "project": "CLUB HOUSE",
    "url": "https://docs.google.com/spreadsheets/d/1Bm0BIx028BjkgPfx6vqonPNrq6c_Byl80NkmijQAPLU/edit?usp=drivesdk"
  },
  {
    "project": "CN8-2",
    "url": "https://docs.google.com/spreadsheets/d/1RBKsCWN3k6aOsx0427BmiuGslDWRx8CgDv0AQhXE50A/edit?usp=drivesdk"
  },
  {
    "project": "CR5-1B",
    "url": "https://docs.google.com/spreadsheets/d/12H48FWl7PvQzLLs6UphWcB7_JpML4ueK42ZszNDgODc/edit?usp=drivesdk"
  },
  {
    "project": "D1 MENSION",
    "url": "https://docs.google.com/spreadsheets/d/1qE0Vj6yYpOLRJvJc8BUXvLChW-knt_pnGfagZmHZNmM/edit?usp=drivesdk"
  },
  {
    "project": "DELASOL",
    "url": "https://docs.google.com/spreadsheets/d/1qCr5PDonMuu86Fc_iI1dm58qu_oim8GY7BKSb7_tEto/edit?usp=drivesdk"
  },
  {
    "project": "EATON",
    "url": "https://docs.google.com/spreadsheets/d/1zg5hMATwf6QVWlXUMiFzFcMW0qRgNd-aD4cL_U8PUUs/edit?usp=drivesdk"
  },
  {
    "project": "ELYSIAN",
    "url": "https://docs.google.com/spreadsheets/d/1psyGxQsHf7CbGqVSgQdiwHonN3UztxAthKa6iHkAR4Y/edit?usp=drivesdk"
  },
  {
    "project": "FELIZENVISTA",
    "url": "https://docs.google.com/spreadsheets/d/1gfnrnxT-6sliM5FUOzepXY7-8HEkWbdXIttW7mm3-po/edit?usp=drivesdk"
  },
  {
    "project": "FOXCONN",
    "url": "https://docs.google.com/spreadsheets/d/1Rfn7C3jbJKA8KMwjKIbeEqpeMElE4pSfTKowS1cfIO4/edit?usp=drivesdk"
  },
  {
    "project": "H14-3",
    "url": "https://docs.google.com/spreadsheets/d/1UOcsvgB9VFj_Q4xUZK2TiZVGMb_sQiumguOUIzUUOTM/edit?usp=drivesdk"
  },
  {
    "project": "HAPPY SGSU",
    "url": "https://docs.google.com/spreadsheets/d/1fIMj1HwdlZeYnT04o2oiNMn4QVVcXjsXD0IDxvwL-68/edit?usp=drivesdk"
  },
  {
    "project": "HERITAGE",
    "url": "https://docs.google.com/spreadsheets/d/1CnIkNkqAMFHARXuR7lxvs5MLE4uNI7H_GyYcNShY84g/edit?usp=drivesdk"
  },
  {
    "project": "KRISTA",
    "url": "https://docs.google.com/spreadsheets/d/1KYHgS88D7RuT7wtiSOovSgPFgFqjDNwMgmauqzmB8O4/edit?usp=drivesdk"
  },
  {
    "project": "KRISVUE",
    "url": "https://docs.google.com/spreadsheets/d/1pnteEXRwvj4KhkmPSFrqNI7SbZ2BupEQKj85SYV6Nig/edit?usp=drivesdk"
  },
  {
    "project": "M5M6",
    "url": "https://docs.google.com/spreadsheets/d/10ujPS6vADumsazV-RqySbdo4hJylnEaRfcEq0vmegVM/edit?usp=drivesdk"
  },
  {
    "project": "OCEAN LINK",
    "url": "https://docs.google.com/spreadsheets/d/1cq539R49hyE4rxhAb4_5zovvDIOLE1bxqRAuCmiRc5Q/edit?usp=drivesdk"
  },
  {
    "project": "PHU HUNG",
    "url": "https://docs.google.com/spreadsheets/d/1gOEvJmOCW9EV5zfBNyJZ35a8EtMZihI2yZyuKj93dVg/edit?usp=drivesdk"
  },
  {
    "project": "S6-1",
    "url": "https://docs.google.com/spreadsheets/d/1whbLb_ce9y4s78u4lMknP9Qp5YxEQeAZOD6t20dDeoA/edit?usp=drivesdk"
  },
  {
    "project": "S13-2",
    "url": "https://docs.google.com/spreadsheets/d/1s7-EZqTfS_6raZDxpK74m5gxDoAbRwBIJptCkG2lyUg/edit?usp=drivesdk"
  },
  {
    "project": "S19-3",
    "url": "https://docs.google.com/spreadsheets/d/1u7sosXL596akGpaJAYAgO0Cp6h4fS70hsOTtapwdQzc/edit?usp=drivesdk"
  },
  {
    "project": "SA",
    "url": "https://docs.google.com/spreadsheets/d/1uo_rtVJFc1YCFh1imtzUySGfCQx--lsFH-8R89RPkl4/edit?usp=drivesdk"
  },
  {
    "project": "SSIS",
    "url": "https://docs.google.com/spreadsheets/d/1obX_1Gq8_UYNZMFbZSo6mbIQ9DdCMn6j9JoRQDIMENM/edit?usp=drivesdk"
  },
  {
    "project": "SSR",
    "url": "https://docs.google.com/spreadsheets/d/1ANwouHlL0p0HWjBAdK-5-zlSo84iDjWQxTmRa9rQzeo/edit?usp=drivesdk"
  },
  {
    "project": "SUNWAH",
    "url": "https://docs.google.com/spreadsheets/d/1CSDC2y4uNkWGDSun7K8pWeimI7npgCKlqiRuSEfQKik/edit?usp=drivesdk"
  },
  {
    "project": "中健厂房",
    "url": "https://docs.google.com/spreadsheets/d/1KIrsFSLkT02OKSNFCZttwyMh2-zQayYC-IBPILtG8Ds/edit?usp=drivesdk"
  },
  {
    "project": "大幅莲花8区",
    "url": "https://docs.google.com/spreadsheets/d/1tEmxVokr07sRRl2wQ1dQQQqbxgz3CJ3GMsBVdPEe1ZM/edit?usp=drivesdk"
  },
  {
    "project": "大福5区",
    "url": "https://docs.google.com/spreadsheets/d/1-Vb-zKdn9MUhu8E9464zXl2QBTn11iTt9fxVT5VgzIc/edit?usp=drivesdk"
  },
  {
    "project": "大福莲花市政",
    "url": "https://docs.google.com/spreadsheets/d/1NeKeWL9UUK6zLkJWnNHQV4k2AOP3MHnA6VW_5ABClUs/edit?usp=drivesdk"
  },
  {
    "project": "理文造纸厂",
    "url": "https://docs.google.com/spreadsheets/d/1QPX4diIHPta45Sfw8YNB2oFHcsOy9vbVrMecHwLkYCk/edit?usp=drivesdk"
  },
  {
    "project": "红鹤别墅1.1区",
    "url": "https://docs.google.com/spreadsheets/d/1C2s60lg79LyytVZa9Ok5zMR8l2kzUbdo3saoiXZjkeA/edit?usp=drivesdk"
  }
]);
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Vary','Origin');
  if(req.method!=='POST')return res.status(405).json({error:'Only POST supported.'});
  if(!req.headers.host||req.headers.origin!=='https://'+req.headers.host)
    return res.status(403).json({error:'Access denied.'});
  try{
    if(process.env.VERCEL_ENV!=='production')return res.status(403).json({error:'Access denied.'});
    const config=readConfig(process.env);
    if(config.project!=='cscecmep-payment')return res.status(403).json({error:'Access denied.'});
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    const result=await handleDirectory({jwt:String(req.headers['x-firebase-id-token']||''),body,config,env:process.env,projects});
    return res.status(200).json(result);
  }catch(error){
    const ledgerCodes=new Set(['LEDGER_NOT_CONFIGURED','LEDGER_GOOGLE_AUTH_FAILED','LEDGER_GOOGLE_ACCESS_DENIED','LEDGER_GOOGLE_READ_FAILED','LEDGER_MAIN_UNVERIFIED','LEDGER_TOO_LARGE','LEDGER_BUSY']);
    if(ledgerCodes.has(error?.ledgerCode))return res.status([422,502,503].includes(error.statusCode)?error.statusCode:503).json({error:error.ledgerCode});
    return res.status([409,503].includes(error?.statusCode)?error.statusCode:403).json({error:'Directory unavailable or access denied.'});
  }
};
