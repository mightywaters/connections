/* Sample maps. Each map: title, intro, center label, areas (id, t = name, x = description, s = items), links (pairs of area ids). */
window.CN_SAMPLES = [
{
  id: 'sample-life',
  title: 'Life after a new disability',
  intro: 'A new disability touches every part of life, and each part pulls on the others. Tap any area to see what is inside and what it connects to.',
  center: 'You',
  areas: [
    { id: 'medical', t: 'Medical', x: 'Hospitals, rehab and the doctors who guide recovery.', s: ['Diagnosis', 'Hospital stay', 'Inpatient rehab', 'Specialists', 'Tests & imaging', 'Follow-up visits', 'Bladder & bowel care', 'Skin care'] },
    { id: 'pain', t: 'Pain', x: 'Nerve pain, spasms and overuse pain affect sleep, mood and activity.', s: ['Nerve pain', 'Spasms', 'Shoulder pain', 'Pain doctor', 'Medicine', 'Sleep'] },
    { id: 'insurance', t: 'Health insurance', x: 'Decides what care, equipment and therapy gets paid for.', s: ['Medicare', 'Medicaid', 'Private plan', 'Prior approvals', 'Denials & appeals', 'COBRA'] },
    { id: 'otherins', t: 'Insurance', x: 'Disability, accident and life insurance can replace lost income.', s: ['Short-term disability', 'Long-term disability', 'Auto / accident claim', 'Life insurance', "Workers' comp"] },
    { id: 'money', t: 'Financial', x: 'Income often drops while costs rise. Benefits help close the gap.', s: ['SSDI', 'SSI', 'ABLE account', 'Bills & debt', 'Savings', 'Budget'] },
    { id: 'work', t: 'Work', x: 'Returning to work, school or a new career, with the right support.', s: ['Vocational rehab', 'Training', 'Accommodations', 'Ticket to Work', 'New career'] },
    { id: 'job', t: 'Impact on job', x: 'Leave, job protection and what to tell your employer.', s: ['FMLA leave', 'Telling HR', 'Job protection', 'Reduced hours', 'Benefits counseling'] },
    { id: 'dme', t: 'Equipment', x: 'Durable medical equipment: the wheelchair and everything around it.', s: ['Wheelchair', 'Cushion', 'Shower chair', 'Hospital bed', 'Transfer board', 'Supplier', 'Repairs'] },
    { id: 'exercise', t: 'Exercise', x: 'Staying strong protects your heart, weight, mood and shoulders.', s: ['PT / OT', 'Adaptive fitness', 'Strength', 'Weight', 'Adaptive sports'] },
    { id: 'family', t: 'Family', x: 'Roles change for partners, kids and parents. Everyone adjusts.', s: ['Partner', 'Children', 'Parents', 'Caregiving', 'Respite', 'Family counseling'] },
    { id: 'social', t: 'Social', x: 'Friendships, dating and getting out look different, and still matter.', s: ['Friends', 'Dating', 'Going out', 'Accessible places', 'Faith community'] },
    { id: 'isolation', t: 'Isolation', x: 'Barriers and pain can cut people off. Connection is part of recovery.', s: ['Loneliness', 'Depression', 'Transportation', 'Counseling', '988'] },
    { id: 'community', t: 'Community', x: 'People who have been there: mentors, groups and advocates.', s: ['Peer mentors', 'Support groups', 'Advocacy', 'Events'] },
    { id: 'animals', t: 'Animals', x: 'Service dogs and pets bring help, routine and companionship.', s: ['Service dog', 'Pets', 'Therapy animals', 'Pet care help'] },
    { id: 'resources', t: 'Resources', x: 'Programs that connect the pieces: independent living, 211, advocates.', s: ['Independent living center', '211', 'Protection & advocacy', 'Assistive tech programs', 'Paratransit'] },
    { id: 'studies', t: 'Medical studies', x: 'Research studies and clinical trials, plus what new science means for you.', s: ['Clinical trials', 'Model Systems', 'New treatments', 'Research news'] }
  ],
  links: [['medical','pain'],['medical','insurance'],['medical','dme'],['medical','studies'],['medical','exercise'],['insurance','dme'],['insurance','money'],['insurance','job'],['otherins','money'],['money','work'],['money','family'],['money','dme'],['work','job'],['job','otherins'],['pain','isolation'],['pain','exercise'],['family','social'],['social','isolation'],['isolation','community'],['community','animals'],['animals','isolation'],['exercise','community'],['dme','exercise'],['resources','money'],['resources','community'],['resources','work'],['resources','studies'],['family','pain'],['social','community']]
}
];
