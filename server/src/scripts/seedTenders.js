import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Tender from '../models/Tender.js';

const locations = [
  ['Uttar Pradesh','Lucknow','Lucknow',226001,26.8467,80.9462],
  ['Uttar Pradesh','Varanasi','Varanasi',221002,25.3176,82.9739],
  ['Bihar','Patna','Patna',800001,25.5941,85.1376],
  ['Bihar','Gaya','Gaya',823001,24.7914,85.0002],
  ['Delhi','Central Delhi','New Delhi',110001,28.6139,77.2090],
  ['Delhi','New Delhi','Dwarka',110075,28.5921,77.0460],
  ['Haryana','Gurugram','Gurugram',122001,28.4595,77.0266],
  ['Punjab','Chandigarh','Chandigarh',160017,30.7333,76.7794],
  ['Rajasthan','Jaipur','Jaipur',302001,26.9124,75.7873],
  ['Himachal Pradesh','Shimla','Shimla',171001,31.1048,77.1734],
  ['Uttarakhand','Dehradun','Dehradun',248001,30.3165,78.0322],
  ['Jammu and Kashmir','Srinagar','Srinagar',190001,34.0837,74.7973],
  ['Ladakh','Leh','Leh',194101,34.1526,77.5770],
  ['Chandigarh','Chandigarh','Chandigarh',160017,30.7333,76.7794],
  ['Madhya Pradesh','Bhopal','Bhopal',462001,23.2599,77.4126],
  ['Madhya Pradesh','Indore','Indore',452001,22.7196,75.8577],
  ['Chhattisgarh','Raipur','Raipur',492001,21.2514,81.6296],
  ['Maharashtra','Mumbai','Mumbai',400001,19.0760,72.8777],
  ['Maharashtra','Pune','Pune',411001,18.5204,73.8567],
  ['Maharashtra','Nagpur','Nagpur',440001,21.1458,79.0882],
  ['Gujarat','Ahmedabad','Ahmedabad',380001,23.0225,72.5714],
  ['Gujarat','Surat','Surat',395003,21.1702,72.8311],
  ['Goa','North Goa','Panaji',403001,15.4909,73.8278],
  ['Karnataka','Bengaluru Urban','Bengaluru',560001,12.9716,77.5946],
  ['Kerala','Ernakulam','Kochi',682001,9.9312,76.2673],
  ['Kerala','Thiruvananthapuram','Thiruvananthapuram',695001,8.5241,76.9366],
  ['Tamil Nadu','Chennai','Chennai',600001,13.0827,80.2707],
  ['Tamil Nadu','Coimbatore','Coimbatore',641001,11.0168,76.9558],
  ['Telangana','Hyderabad','Hyderabad',500001,17.3850,78.4867],
  ['Andhra Pradesh','Visakhapatnam','Visakhapatnam',530001,17.6868,83.2185],
  ['West Bengal','Kolkata','Kolkata',700001,22.5726,88.3639],
  ['Odisha','Khordha','Bhubaneswar',751001,20.2961,85.8245],
  ['Jharkhand','Ranchi','Ranchi',834001,23.3441,85.3096],
  ['Assam','Kamrup Metropolitan','Guwahati',781001,26.1445,91.7362],
  ['Meghalaya','East Khasi Hills','Shillong',793001,25.5788,91.8933],
  ['Manipur','Imphal West','Imphal',795001,24.8170,93.9368],
  ['Mizoram','Aizawl','Aizawl',796001,23.7271,92.7176],
  ['Nagaland','Dimapur','Dimapur',797112,25.9073,93.7277],
  ['Tripura','West Tripura','Agartala',799001,23.8315,91.2868],
  ['Arunachal Pradesh','Papum Pare','Itanagar',791111,27.0844,93.6053],
  ['Sikkim','East Sikkim','Gangtok',737101,27.3389,88.6065],
  ['Andaman and Nicobar Islands','South Andaman','Port Blair',744101,11.6234,92.7265],
  ['Lakshadweep','Lakshadweep','Kavaratti',682555,10.5593,72.6358],
  ['Puducherry','Puducherry','Puducherry',605001,11.9416,79.8083],
  ['Dadra and Nagar Haveli and Daman and Diu','Daman','Daman',396210,20.3974,72.8328],
];

const categories = [
  ['Road Construction','Road widening and pavement works','Public Works Department','Highway and road contractor'],
  ['Building Construction','Construction of public buildings','Public Works Department','Civil construction contractor'],
  ['Civil Engineering','Civil infrastructure rehabilitation','Engineering Department','Civil engineering contractor'],
  ['Electrical Works','Electrical distribution and lighting','Electricity Department','Electrical contractor'],
  ['Mechanical Works','Mechanical plant operation and maintenance','Industrial Engineering Department','Mechanical contractor'],
  ['Water Supply','Urban water distribution','Public Health Engineering Department','Water supply contractor'],
  ['Sanitation','Public sanitation programme','Urban Local Bodies Department','Sanitation service provider'],
  ['Drainage and Sewerage','Stormwater and sewer network','Municipal Engineering Department','Drainage contractor'],
  ['IT and Software','Custom software and system integration','Directorate of Information Technology','IT system integrator'],
  ['Networking and Hardware','Enterprise network infrastructure','State IT Department','OEM-authorised hardware supplier'],
  ['Medical Equipment','Diagnostic and clinical equipment supply','Health and Family Welfare Department','Medical equipment supplier'],
  ['Hospital Services','Hospital support services','Health Department','Registered healthcare service provider'],
  ['Education Infrastructure','School and training infrastructure','School Education Department','Education infrastructure contractor'],
  ['Furniture Supply','Institutional furniture procurement','General Administration Department','Furniture manufacturer or authorised supplier'],
  ['Transportation','Public transport operation','Transport Department','Fleet and transport operator'],
  ['Security Services','Government premises security','Home Department','Licensed security service provider'],
  ['Cleaning and Maintenance','Facility cleaning and upkeep','Municipal Administration Department','Facility management agency'],
  ['Solar Energy','Solar installation and maintenance','Renewable Energy Department','MNRE-registered solar contractor'],
  ['Renewable Energy','Renewable energy project development','New and Renewable Energy Department','Renewable energy developer'],
  ['Agriculture','Agricultural equipment and input supply','Agriculture Department','Agricultural service provider'],
  ['Irrigation','Irrigation canal and pump works','Water Resources Department','Irrigation works contractor'],
  ['Railway Infrastructure','Rail-adjacent infrastructure package','Railway Zonal Works Unit','Railway-empanelled contractor'],
  ['Public Works','General public infrastructure','State Public Works Department','Registered public works contractor'],
  ['Urban Development','Urban civic infrastructure','Urban Development Department','Urban infrastructure contractor'],
  ['Smart City Projects','Integrated smart city deployment','Smart City Special Purpose Vehicle','Smart city system integrator'],
  ['Government Vehicle Procurement','Government vehicle supply','Transport Commissionerate','OEM-authorised vehicle dealer'],
  ['Consultancy Services','Technical and advisory consultancy','Planning Department','Registered consulting firm'],
  ['Printing and Stationery','Official printing and stationery supply','Directorate of Printing and Stationery','Registered printing supplier'],
  ['Food Supply','Institutional food supply','Public Distribution and Social Welfare Department','Licensed food supply agency'],
  ['Waste Management','Solid waste collection and processing','Municipal Solid Waste Department','Waste management operator'],
];

function pad(value, length) {
  return String(value).padStart(length, '0');
}

function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function inIndia(latitude, longitude) {
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= 6 && latitude <= 38
    && longitude >= 68 && longitude <= 98;
}

function buildTenders() {
  const tenders = [];
  const now = new Date('2026-11-26T00:00:00.000Z');

  for (let index = 0; index < 300; index += 1) {
    const location = locations[index % locations.length];
    const category = categories[index % categories.length];
    const [state, district, address, pincode, latitude, longitude] = location;
    const [categoryName, subCategory, departmentSuffix, eligibilityText] = category;
    const department = `${departmentSuffix} ${state}`;
    const sequence = index + 1;
    const publishOffset = (index * 3) % 48;
    const deadlineOffset = 24 + ((index * 7) % 75);
    const publishDate = addDays(now, -publishOffset);
    const submissionDeadline = addDays(publishDate, deadlineOffset);
    const openingDate = addDays(submissionDeadline, 3 + (index % 5));

    const estimatedValue = index % 17 === 0
      ? 500000000
      : 100000 + ((index * 1370000) % 450000000);
    const emdAmount = Math.max(10000, Math.round(estimatedValue * (0.008 + (index % 5) * 0.002)));
    const tenderFeeAmount = estimatedValue >= 100000000 ? 25000 : 500 + ((index % 9) * 500);
    const title = `${subCategory} — ${district} ${['Procurement Package','Development Programme','Integrated Works Package','Service Contract','Infrastructure Improvement'][index % 5]} ${pad(sequence, 3)}`;

    const description = `Procurement of ${subCategory.toLowerCase()} for public facilities in ${district}, ${state}. Scope includes mobilisation, quality assurance, statutory compliance, execution or supply, reporting, and handover as specified in the tender documents. The procurement is representative synthetic sample data and does not describe an official award or live government notice.`;

    tenders.push({
      title,
      tenderNumber: `TSSA-SAMPLE-${pad(sequence, 3)}-2026`,
      description,
      department,
      organization: `${state} ${departmentSuffix}`,
      category: categoryName,
      subCategory,
      location: {
        state,
        district,
        address: `${district}, ${state}`,
        pincode: String(pincode),
        coordinates: { latitude, longitude, approximate: true },
      },
      estimatedValue,
      emdAmount,
      tenderFeeAmount,
      publishDate,
      submissionDeadline,
      openingDate,
      status: index % 19 === 0 ? 'closed' : 'open',
      eligibility: [
        eligibilityText,
        'Valid GST registration',
        'Audited financial statements for the preceding three years',
        'Required technical experience and personnel',
      ],
      documentUrls: [],
      sourceName: 'TenderSaathi synthetic dataset',
      sourceRecordId: `TSSA-SYNTH-${pad(sequence, 3)}`,
      sourceKey: `SYNTH-TSSA-2026-${pad(sequence, 3)}`,
      sourceReference: `SYNTHETIC-2026-${pad(sequence, 3)}`,
      sourceCategoryCode: `TS-${pad(index % 30 + 1, 2)}`,
      sourceStatus: 'sample',
      sourceLastSyncedAt: now,
      sourceVerification: 'unverified',
      isDemo: true,
      recordType: 'sample',
    });
  }
  return tenders;
}

async function seedTenders() {
  await connectDatabase();
  const records = buildTenders();
  let inserted = 0;
  let existing = 0;
  let failed = 0;
  const stateDistribution = {};
  const categoryDistribution = {};

  for (const record of records) {
    try {
      if (!inIndia(record.location.coordinates.latitude, record.location.coordinates.longitude)) {
        throw new Error(`Invalid coordinates for ${record.tenderNumber}`);
      }
      const document = new Tender(record);
      await document.validate();
      const result = await Tender.updateOne(
        { sourceKey: record.sourceKey },
        { $setOnInsert: record },
        { upsert: true, runValidators: true },
      );
      if (result.upsertedCount === 1) inserted += 1;
      else existing += 1;

      const state = record.location.state;
      const category = record.category;
      stateDistribution[state] = (stateDistribution[state] || 0) + 1;
      categoryDistribution[category] = (categoryDistribution[category] || 0) + 1;
    } catch (error) {
      failed += 1;
      console.error(`Failed ${record.tenderNumber}: ${error.message}`);
    }
  }

  const sampleCount = await Tender.countDocuments({ recordType: 'sample' });
  const duplicateCount = await Tender.aggregate([
    { $match: { recordType: 'sample', tenderNumber: /^TSSA-SAMPLE-/ } },
    { $group: { _id: '$tenderNumber', count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $count: 'duplicates' },
  ]);

  console.log(JSON.stringify({
    processed: records.length,
    inserted,
    alreadyExisting: existing,
    failed,
    totalSampleRecordsInDatabase: sampleCount,
    duplicateSampleReferenceNumbers: duplicateCount[0]?.duplicates || 0,
    validCoordinateRecords: records.length - failed,
    stateDistribution,
    categoryDistribution,
  }, null, 2));
  await mongoose.disconnect();
}

seedTenders().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exitCode = 1;
});
