"""Mock AI adapters (speech-to-text, translation, note drafting, OCR, discharge simplification)."""
import re

SCRIPTS = {
    "fever": {
        "keywords": ["fever", "cough", "cold", "viral", "body ache", "throat"],
        "en": [
            "Doctor: Good morning. What brings you in today?",
            "Patient: I have had fever and body ache for three days, and a mild cough.",
            "Doctor: Any breathing difficulty or chest pain?",
            "Patient: No, only weakness and loss of appetite.",
            "Doctor: Your temperature is 100.8°F. Throat is slightly red. This looks like a viral fever.",
            "Doctor: Take paracetamol 650 mg when fever is above 100, drink plenty of fluids, and rest. Come back if fever lasts beyond five days.",
        ],
        "hi": [
            "डॉक्टर: नमस्ते। आज आप किस वजह से आए हैं?",
            "मरीज़: मुझे तीन दिन से बुखार और बदन दर्द है, और हल्की खांसी भी है।",
            "डॉक्टर: क्या सांस लेने में तकलीफ़ या सीने में दर्द है?",
            "मरीज़: नहीं, बस कमज़ोरी है और भूख नहीं लगती।",
            "डॉक्टर: आपका तापमान 100.8°F है। गला थोड़ा लाल है। यह वायरल बुखार लगता है।",
            "डॉक्टर: बुखार 100 से ऊपर हो तो पैरासिटामोल 650 mg लें, खूब पानी पिएं और आराम करें। पाँच दिन से ज़्यादा बुखार रहे तो फिर आएं।",
        ],
        "mr": [
            "डॉक्टर: नमस्कार. आज तुम्ही कशासाठी आला आहात?",
            "रुग्ण: मला तीन दिवसांपासून ताप आणि अंगदुखी आहे, आणि थोडा खोकलाही आहे.",
            "डॉक्टर: श्वास घ्यायला त्रास किंवा छातीत दुखणे आहे का?",
            "रुग्ण: नाही, फक्त अशक्तपणा आहे आणि भूक लागत नाही.",
            "डॉक्टर: तुमचे तापमान 100.8°F आहे. घसा थोडा लाल आहे. हा विषाणूजन्य ताप वाटतो.",
            "डॉक्टर: ताप 100 पेक्षा जास्त असेल तर पॅरासिटामॉल 650 mg घ्या, भरपूर पाणी प्या आणि विश्रांती घ्या. पाच दिवसांपेक्षा जास्त ताप राहिला तर पुन्हा या.",
        ],
        "notes": {
            "chief_complaint": "Fever with body ache for 3 days, mild cough",
            "history": "No breathlessness or chest pain. Generalised weakness, reduced appetite.",
            "examination": "Temp 100.8°F, mild pharyngeal congestion.",
            "diagnosis": "Suspected viral fever",
            "plan": "Oral fluids and rest. Review if fever persists beyond 5 days or warning signs appear.",
            "prescriptions": ["Paracetamol 650 mg tablet - 1 tablet SOS if temp > 100°F, max 4 per day, for 3 days"],
        },
    },
    "bp": {
        "keywords": ["bp", "pressure", "chest", "heart", "palpitation", "hypertension", "headache"],
        "en": [
            "Doctor: Hello, how have you been since the last visit?",
            "Patient: I sometimes get a headache in the morning, and my home BP readings were around 150 by 95.",
            "Doctor: Any chest pain, breathlessness or swelling in the legs?",
            "Patient: No chest pain. I feel a little tired after climbing stairs.",
            "Doctor: Today your BP is 148 by 94. Heart sounds are normal. We will start a daily BP tablet.",
            "Doctor: Take telmisartan 40 mg once every morning, reduce salt, walk 30 minutes daily, and review in two weeks with your BP diary.",
        ],
        "hi": [
            "डॉक्टर: नमस्ते, पिछली बार के बाद से आप कैसे हैं?",
            "मरीज़: मुझे कभी-कभी सुबह सिरदर्द होता है, और घर पर BP लगभग 150/95 आता है।",
            "डॉक्टर: क्या सीने में दर्द, सांस फूलना या पैरों में सूजन है?",
            "मरीज़: सीने में दर्द नहीं है। सीढ़ियाँ चढ़ने के बाद थोड़ी थकान होती है।",
            "डॉक्टर: आज आपका BP 148/94 है। दिल की आवाज़ सामान्य है। हम रोज़ की BP की गोली शुरू करेंगे।",
            "डॉक्टर: रोज़ सुबह एक बार टेल्मिसार्टन 40 mg लें, नमक कम करें, रोज़ 30 मिनट चलें, और दो हफ़्ते बाद BP डायरी के साथ दिखाएं।",
        ],
        "mr": [
            "डॉक्टर: नमस्कार, मागच्या भेटीनंतर तुमची तब्येत कशी आहे?",
            "रुग्ण: मला कधी कधी सकाळी डोकेदुखी होते, आणि घरी BP साधारण 150/95 येतो.",
            "डॉक्टर: छातीत दुखणे, धाप लागणे किंवा पायांना सूज आहे का?",
            "रुग्ण: छातीत दुखत नाही. जिने चढल्यावर थोडा थकवा येतो.",
            "डॉक्टर: आज तुमचा BP 148/94 आहे. हृदयाचे ठोके सामान्य आहेत. आपण रोजची BP ची गोळी सुरू करू.",
            "डॉक्टर: रोज सकाळी एकदा टेल्मिसार्टन 40 mg घ्या, मीठ कमी करा, रोज 30 मिनिटे चाला, आणि दोन आठवड्यांनी BP डायरीसह दाखवा.",
        ],
        "notes": {
            "chief_complaint": "Morning headaches, home BP ~150/95",
            "history": "No chest pain or pedal oedema. Mild exertional fatigue.",
            "examination": "BP 148/94 mmHg, heart sounds normal.",
            "diagnosis": "Stage 1 hypertension",
            "plan": "Low-salt diet, 30 min daily walk, home BP diary. Review in 2 weeks.",
            "prescriptions": ["Telmisartan 40 mg tablet - 1 tablet once daily in the morning, for 14 days"],
        },
    },
    "knee": {
        "keywords": ["knee", "joint", "back", "ortho", "fracture", "sprain", "leg"],
        "en": [
            "Doctor: Tell me about the knee pain.",
            "Patient: My right knee has been painful for two weeks, worse while climbing stairs.",
            "Doctor: Any injury, fever or swelling?",
            "Patient: No injury. Slight swelling in the evening.",
            "Doctor: There is mild tenderness and crepitus. It looks like early osteoarthritis. We will get an X-ray.",
            "Doctor: Take a pain-relief tablet after food for five days, start quadriceps exercises, and avoid squatting. Review with the X-ray report.",
        ],
        "hi": [
            "डॉक्टर: घुटने के दर्द के बारे में बताइए।",
            "मरीज़: मेरे दाहिने घुटने में दो हफ़्ते से दर्द है, सीढ़ियाँ चढ़ते समय ज़्यादा होता है।",
            "डॉक्टर: कोई चोट, बुखार या सूजन?",
            "मरीज़: कोई चोट नहीं। शाम को हल्की सूजन आती है।",
            "डॉक्टर: हल्का दर्द और चटकने की आवाज़ है। यह शुरुआती ऑस्टियोआर्थराइटिस लगता है। हम एक्स-रे करवाएंगे।",
            "डॉक्टर: पाँच दिन खाने के बाद दर्द की गोली लें, जांघ की कसरत शुरू करें, और उकड़ूं बैठने से बचें। एक्स-रे रिपोर्ट के साथ दिखाएं।",
        ],
        "mr": [
            "डॉक्टर: गुडघेदुखीबद्दल सांगा.",
            "रुग्ण: माझा उजवा गुडघा दोन आठवड्यांपासून दुखतो आहे, जिने चढताना जास्त दुखतो.",
            "डॉक्टर: काही इजा, ताप किंवा सूज?",
            "रुग्ण: इजा नाही. संध्याकाळी थोडी सूज येते.",
            "डॉक्टर: दाब दिल्यावर थोडे दुखते आणि कटकट आवाज येतो. हा सुरुवातीचा ऑस्टियोआर्थरायटिस वाटतो. आपण एक्स-रे काढू.",
            "डॉक्टर: पाच दिवस जेवणानंतर वेदनाशामक गोळी घ्या, मांडीचे व्यायाम सुरू करा, आणि उकिडवे बसणे टाळा. एक्स-रे रिपोर्टसह दाखवा.",
        ],
        "notes": {
            "chief_complaint": "Right knee pain for 2 weeks, worse on stairs",
            "history": "No trauma or fever. Mild evening swelling.",
            "examination": "Mild medial joint-line tenderness, crepitus on movement.",
            "diagnosis": "Suspected early osteoarthritis, right knee",
            "plan": "X-ray right knee (standing AP/lateral). Quadriceps strengthening, avoid squatting. Review with report.",
            "prescriptions": ["Paracetamol 650 mg tablet - 1 tablet twice daily after food, for 5 days"],
        },
    },
}


def pick_script(reason: str) -> str:
    text = (reason or "").lower()
    for key, script in SCRIPTS.items():
        if any(k in text for k in script["keywords"]):
            return key
    return "fever"


def transcript(script_key: str, lang: str) -> list[str]:
    return SCRIPTS[script_key][lang]


def draft_notes(script_key: str) -> dict:
    notes = SCRIPTS[script_key]["notes"]
    return {**notes, "prescriptions": list(notes["prescriptions"])}


SAMPLE_DISCHARGE_TEXT = """APEX DEMO HOSPITAL - DISCHARGE SUMMARY (SYNTHETIC DEMO DATA)
Patient: Rohan Verma   Age/Sex: 42/M   IP No: DEMO-IP-2041
Length of stay: 2 days   Consultant: Dr. Rajesh Sharma (Cardiology)
Diagnosis: Hypertensive urgency with acid peptic disease
Hospital course: Admitted with BP 190/110 and headache. Treated with IV and oral antihypertensives. BP controlled at discharge.
Discharge Medications:
Tab. Telma 40 mg 1-0-0 OD x 30 days
Tab. Pantocid 40 mg 1-0-0 OD before breakfast x 14 days
Tab. Dolo 650 mg SOS for headache, max 3 per day
Advice:
Low salt diet, avoid smoking, walk 30 min daily.
Check BP twice daily and maintain a diary.
Follow-up: Cardiology OPD after 7 days with BP diary.
Warning signs: Return to emergency if severe headache, chest pain, breathlessness, weakness of one side of body or BP above 180/110."""

SAMPLE_DISCHARGE_PEDIATRIC = """APEX DEMO HOSPITAL - DISCHARGE SUMMARY (SYNTHETIC DEMO DATA)
Patient: Aarav Verma   Age/Sex: 6/M   IP No: DEMO-IP-2077
Length of stay: 3 days   Consultant: Dr. Amit Kulkarni (Pediatrics)
Diagnosis: Acute gastroenteritis with mild dehydration
Hospital course: Admitted with loose stools and vomiting. Given IV fluids and ORS. Tolerating oral feeds at discharge.
Discharge Medications:
ORS 200 ml after every loose stool
Syp. Zinc 20 mg OD x 14 days
Syp. Paracetamol 120 mg/5 ml 5 ml SOS for fever, max 4 per day
Advice:
Continue breastfeeding or home food, give boiled water, wash hands before feeding.
Follow-up: Pediatric OPD after 5 days.
Warning signs: Return to emergency if the child is very drowsy, not passing urine for 6 hours, has blood in stools or repeated vomiting."""

MOCK_PRESCRIPTION_OCR = ["Augmentin 625 Duo", "Pantocid 40", "Dolo 650"]

SECTION_RULES = [
    ("diagnosis", ["diagnosis", "final diagnosis"]),
    ("course", ["hospital course", "course in hospital", "treatment given"]),
    ("medicines", ["discharge medications", "discharge medicines", "medications", "medicines", "rx"]),
    ("care", ["advice", "instructions", "diet"]),
    ("follow_up", ["follow-up", "follow up", "review"]),
    ("warning", ["warning signs", "warning", "danger signs", "red flags", "return to emergency"]),
]

TITLES = {
    "en": {"diagnosis": "Why you were admitted", "course": "What was done in hospital", "medicines": "Your medicines",
           "care": "Care at home", "follow_up": "Your next visit", "warning": "Come back to hospital immediately if"},
    "hi": {"diagnosis": "आपको भर्ती क्यों किया गया", "course": "अस्पताल में क्या किया गया", "medicines": "आपकी दवाइयाँ",
           "care": "घर पर देखभाल", "follow_up": "अगली जाँच", "warning": "तुरंत अस्पताल आएं अगर"},
    "mr": {"diagnosis": "तुम्हाला दाखल का केले", "course": "रुग्णालयात काय केले", "medicines": "तुमची औषधे",
           "care": "घरी काळजी", "follow_up": "पुढील तपासणी", "warning": "लगेच रुग्णालयात या जर"},
}

_ABBR = [
    (r"\b1-0-0\b", {"en": "every morning", "hi": "हर सुबह", "mr": "दररोज सकाळी"}),
    (r"\b0-0-1\b", {"en": "every night", "hi": "हर रात", "mr": "दररोज रात्री"}),
    (r"\b1-0-1\b", {"en": "morning and night", "hi": "सुबह और रात", "mr": "सकाळी आणि रात्री"}),
    (r"\b1-1-1\b", {"en": "morning, afternoon and night", "hi": "सुबह, दोपहर और रात", "mr": "सकाळी, दुपारी आणि रात्री"}),
    (r"\bOD\b", {"en": "(once a day)", "hi": "(दिन में एक बार)", "mr": "(दिवसातून एकदा)"}),
    (r"\b(BD|BID)\b", {"en": "twice a day", "hi": "दिन में दो बार", "mr": "दिवसातून दोनदा"}),
    (r"\b(TDS|TID)\b", {"en": "three times a day", "hi": "दिन में तीन बार", "mr": "दिवसातून तीनदा"}),
    (r"\bQID\b", {"en": "four times a day", "hi": "दिन में चार बार", "mr": "दिवसातून चारदा"}),
    (r"\bHS\b", {"en": "at bedtime", "hi": "सोते समय", "mr": "झोपताना"}),
    (r"\b(SOS|PRN)\b", {"en": "only when needed", "hi": "सिर्फ़ ज़रूरत होने पर", "mr": "फक्त गरज असेल तेव्हा"}),
    (r"\bx\s*(\d+)\s*days\b", {"en": r"for \1 days", "hi": r"\1 दिनों तक", "mr": r"\1 दिवस"}),
    (r"\bTab\.\s*", {"en": "Tablet ", "hi": "गोली ", "mr": "गोळी "}),
    (r"\bCap\.\s*", {"en": "Capsule ", "hi": "कैप्सूल ", "mr": "कॅप्सूल "}),
    (r"\bSyp\.\s*", {"en": "Syrup ", "hi": "सिरप ", "mr": "सिरप "}),
    (r"\bInj\.\s*", {"en": "Injection ", "hi": "इंजेक्शन ", "mr": "इंजेक्शन "}),
    (r"\bOPD\b", {"en": "outpatient clinic", "hi": "ओपीडी क्लिनिक", "mr": "ओपीडी क्लिनिक"}),
    (r"\bIV\b", {"en": "drip (IV)", "hi": "ड्रिप (IV)", "mr": "सलाईन (IV)"}),
    (r"\bmax\b", {"en": "maximum", "hi": "अधिकतम", "mr": "जास्तीत जास्त"}),
]


# Phrase-level translations for the bundled sample discharge (mock translation memory).
PLAIN = {
    "Hypertensive urgency with acid peptic disease": {
        "en": "Very high blood pressure that needed urgent treatment, along with acidity / stomach ulcer problems.",
        "hi": "बहुत ज़्यादा ब्लड प्रेशर जिसके लिए तुरंत इलाज ज़रूरी था, साथ में एसिडिटी / पेट के अल्सर की समस्या।",
        "mr": "खूप जास्त रक्तदाब ज्यासाठी तातडीने उपचार आवश्यक होते, सोबत ॲसिडिटी / पोटातील अल्सरचा त्रास."},
    "Admitted with BP 190/110 and headache. Treated with IV and oral antihypertensives. BP controlled at discharge.": {
        "en": "You came with BP 190/110 and a headache. You were given BP medicines through a drip (IV) and by mouth. Your BP was under control when you went home.",
        "hi": "आप BP 190/110 और सिरदर्द के साथ आए थे। आपको ड्रिप (IV) से और मुँह से BP की दवाइयाँ दी गईं। घर जाते समय आपका BP नियंत्रण में था।",
        "mr": "तुम्ही BP 190/110 आणि डोकेदुखीसह आला होता. तुम्हाला सलाईन (IV) द्वारे आणि तोंडाने BP ची औषधे दिली. घरी जाताना तुमचा BP नियंत्रणात होता."},
    "Tab. Telma 40 mg 1-0-0 OD x 30 days": {
        "en": "Telma 40 mg tablet: 1 tablet every morning, once a day, for 30 days.",
        "hi": "टेल्मा 40 mg गोली: हर सुबह 1 गोली, दिन में एक बार, 30 दिनों तक।",
        "mr": "टेल्मा 40 mg गोळी: दररोज सकाळी 1 गोळी, दिवसातून एकदा, 30 दिवस."},
    "Tab. Pantocid 40 mg 1-0-0 OD before breakfast x 14 days": {
        "en": "Pantocid 40 mg tablet: 1 tablet every morning before breakfast, for 14 days.",
        "hi": "पैंटोसिड 40 mg गोली: हर सुबह नाश्ते से पहले 1 गोली, 14 दिनों तक।",
        "mr": "पॅन्टोसिड 40 mg गोळी: दररोज सकाळी नाश्त्यापूर्वी 1 गोळी, 14 दिवस."},
    "Tab. Dolo 650 mg SOS for headache, max 3 per day": {
        "en": "Dolo 650 mg tablet: only when you have a headache. Do not take more than 3 in a day.",
        "hi": "डोलो 650 mg गोली: सिर्फ़ सिरदर्द होने पर। दिन में 3 से ज़्यादा न लें।",
        "mr": "डोलो 650 mg गोळी: फक्त डोकेदुखी असेल तेव्हा. दिवसात 3 पेक्षा जास्त घेऊ नका."},
    "Low salt diet, avoid smoking, walk 30 min daily.": {
        "en": "Eat less salt, do not smoke, and walk for 30 minutes every day.",
        "hi": "नमक कम खाएं, धूम्रपान न करें, और रोज़ 30 मिनट चलें।",
        "mr": "मीठ कमी खा, धूम्रपान करू नका, आणि रोज 30 मिनिटे चाला."},
    "Check BP twice daily and maintain a diary.": {
        "en": "Check your BP two times a day and write it in a diary.",
        "hi": "दिन में दो बार BP जाँचें और डायरी में लिखें।",
        "mr": "दिवसातून दोनदा BP तपासा आणि डायरीत लिहा."},
    "Cardiology OPD after 7 days with BP diary.": {
        "en": "Visit the Cardiology outpatient clinic after 7 days. Bring your BP diary.",
        "hi": "7 दिन बाद कार्डियोलॉजी ओपीडी में दिखाएं। अपनी BP डायरी साथ लाएं।",
        "mr": "7 दिवसांनी कार्डिओलॉजी ओपीडीमध्ये दाखवा. तुमची BP डायरी सोबत आणा."},
    "Return to emergency if severe headache, chest pain, breathlessness, weakness of one side of body or BP above 180/110.": {
        "en": "Go to emergency immediately if you have a severe headache, chest pain, difficulty breathing, weakness on one side of the body, or BP above 180/110.",
        "hi": "तुरंत इमरजेंसी में जाएं अगर तेज़ सिरदर्द, सीने में दर्द, सांस लेने में तकलीफ़, शरीर के एक तरफ़ कमज़ोरी हो, या BP 180/110 से ऊपर हो।",
        "mr": "लगेच इमर्जन्सीमध्ये जा जर तीव्र डोकेदुखी, छातीत दुखणे, श्वास घ्यायला त्रास, शरीराच्या एका बाजूला अशक्तपणा असेल, किंवा BP 180/110 पेक्षा जास्त असेल."},
}


def _plain(text: str, lang: str) -> str:
    if text.strip() in PLAIN:
        return PLAIN[text.strip()][lang]
    out = text
    for pattern, repl in _ABBR:
        out = re.sub(pattern, repl[lang], out, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", out).strip()


def _section_for(line: str):
    low = line.lower().strip()
    for key, prefixes in SECTION_RULES:
        for p in prefixes:
            if low.startswith(p):
                rest = line[len(p):].lstrip(" :-").strip()
                return key, rest
    return None, None


def simplify(text: str) -> dict:
    """Groups source lines into patient-friendly sections; each item keeps its source line number."""
    items: dict[str, list] = {}
    current = None
    for idx, raw in enumerate(text.splitlines(), start=1):
        line = raw.strip()
        if not line:
            continue
        key, rest = _section_for(line)
        if key:
            current = key
            if rest:
                items.setdefault(key, []).append((idx, rest))
            continue
        if current:
            items.setdefault(current, []).append((idx, line))
    order = [k for k, _ in SECTION_RULES]
    result = {}
    for lang in ("en", "hi", "mr"):
        result[lang] = [
            {"key": k, "title": TITLES[lang][k],
             "items": [{"text": _plain(src, lang), "source": src, "source_line": n} for n, src in items[k]]}
            for k in order if k in items
        ]
    return result


def medicine_queries(text: str) -> list[str]:
    """Medicine names from the medicines section, for the comparator."""
    names = []
    for section in simplify(text)["en"]:
        if section["key"] != "medicines":
            continue
        for item in section["items"]:
            src = re.sub(r"^(Tab|Cap|Syp|Inj)\.\s*", "", item["source"], flags=re.IGNORECASE)
            m = re.match(r"([A-Za-z][A-Za-z\- ]*?\s*\d+(?:\.\d+)?)", src)
            names.append((m.group(1) if m else src.split(" ")[0]).strip())
    return names
