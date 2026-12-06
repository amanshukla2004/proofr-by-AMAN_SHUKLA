"""Canonical names and the variants they appear under, for institutions and companies.

Used in two places:
  1. To pull education and past employers out of founder bios and company stories.
  2. To match the user's CV against founders. "IIT-B" and "IIT Bombay" must count as the same college.
"""

IIT_CITIES = ["Bombay", "Delhi", "Madras", "Kanpur", "Kharagpur", "Roorkee", "Guwahati", "Hyderabad",
              "BHU", "Indore", "Mandi", "Ropar", "Patna", "Gandhinagar", "Jodhpur", "Bhubaneswar",
              "Tirupati", "Palakkad", "Dhanbad", "Bhilai", "Goa", "Jammu", "Dharwad"]
IIT_SHORT = {"Bombay": ["IITB", "IIT-B", "IIT B"], "Delhi": ["IITD", "IIT-D"], "Madras": ["IITM", "IIT-M"],
             "Kanpur": ["IITK", "IIT-K"], "Kharagpur": ["IIT KGP", "IIT-KGP", "IITKGP"],
             "Roorkee": ["IITR", "IIT-R"], "Guwahati": ["IITG", "IIT-G"], "Hyderabad": ["IITH"],
             "BHU": ["IIT Varanasi", "IIT (BHU)", "IIT-BHU"], "Dhanbad": ["ISM Dhanbad", "IIT (ISM)"]}
IIM_CITIES = ["Ahmedabad", "Bangalore", "Calcutta", "Lucknow", "Kozhikode", "Indore", "Shillong",
              "Udaipur", "Trichy", "Raipur", "Ranchi", "Rohtak", "Kashipur"]
IIM_SHORT = {"Ahmedabad": ["IIMA", "IIM-A"], "Bangalore": ["IIMB", "IIM-B", "IIM Bengaluru"],
             "Calcutta": ["IIMC", "IIM-C", "IIM Kolkata"], "Lucknow": ["IIML", "IIM-L"]}

INSTITUTIONS = {
    "BITS Pilani": ["BITS", "BITS-Pilani", "Birla Institute of Technology and Science"],
    "IIIT Hyderabad": ["IIIT-H", "IIITH", "IIIT-Hyderabad"],
    "IIIT Delhi": ["IIIT-D", "IIITD"],
    "IIIT Bangalore": ["IIIT-B", "IIITB"],
    "IIIT Allahabad": ["IIIT-A", "IIITA"],
    "IISc Bangalore": ["IISc", "Indian Institute of Science"],
    "Delhi Technological University": ["DTU", "Delhi College of Engineering", "DCE"],
    "NSUT Delhi": ["NSIT", "NSUT", "Netaji Subhas"],
    "NIT Trichy": ["NIT Tiruchirappalli", "NITT", "REC Trichy"],
    "NIT Surathkal": ["NITK", "NIT Karnataka"],
    "NIT Warangal": ["NITW"],
    "NIT Calicut": ["NITC"],
    "NIT Kurukshetra": [],
    "NIT Rourkela": [],
    "NIT Allahabad": ["MNNIT"],
    "VIT Vellore": ["VIT", "Vellore Institute of Technology"],
    "Manipal Institute of Technology": ["Manipal", "MIT Manipal", "Manipal University"],
    "SRM University": ["SRM"],
    "Anna University": ["College of Engineering Guindy", "CEG"],
    "Jadavpur University": ["Jadavpur"],
    "College of Engineering Pune": ["COEP"],
    "VJTI Mumbai": ["VJTI"],
    "Thapar University": ["Thapar"],
    "PEC Chandigarh": ["Punjab Engineering College"],
    "Indian School of Business": ["ISB", "ISB Hyderabad"],
    "XLRI": ["XLRI Jamshedpur"],
    "FMS Delhi": ["Faculty of Management Studies"],
    "SRCC": ["Shri Ram College of Commerce"],
    "St. Stephen's College": ["St Stephen's", "St. Stephens"],
    "Delhi University": ["University of Delhi"],
    "Mumbai University": ["University of Mumbai"],
    "NLSIU Bangalore": ["National Law School"],
    "AIIMS": ["All India Institute of Medical Sciences"],
    "ISI Kolkata": ["Indian Statistical Institute"],
    "Stanford": ["Stanford University", "Stanford GSB", "Stanford Graduate School of Business"],
    "MIT": ["Massachusetts Institute of Technology", "MIT Sloan"],
    "Harvard": ["Harvard University", "Harvard Business School", "HBS"],
    "Wharton": ["Wharton School", "UPenn", "University of Pennsylvania"],
    "UC Berkeley": ["Berkeley", "University of California, Berkeley", "Haas"],
    "Carnegie Mellon": ["CMU", "Carnegie Mellon University"],
    "Columbia": ["Columbia University", "Columbia Business School"],
    "INSEAD": [],
    "London Business School": ["LBS"],
    "Oxford": ["University of Oxford"],
    "Cambridge": ["University of Cambridge"],
    "Cornell": ["Cornell University"],
    "Georgia Tech": ["Georgia Institute of Technology"],
    "UIUC": ["University of Illinois", "Urbana-Champaign"],
    "University of Michigan": ["UMich"],
    "Kellogg": ["Northwestern", "Kellogg School of Management"],
    "Chicago Booth": ["Booth School", "University of Chicago"],
    "NYU": ["New York University", "NYU Stern"],
    "Yale": ["Yale University"],
    "Princeton": ["Princeton University"],
    "Caltech": ["California Institute of Technology"],
    "University of Southern California": ["USC"],
    "UCLA": [],
    "University of Texas at Austin": ["UT Austin"],
    "Purdue": ["Purdue University"],
    "National University of Singapore": ["NUS"],
}
for c in IIT_CITIES:
    INSTITUTIONS[f"IIT {c}"] = [f"IIT-{c}", f"IIT, {c}", f"Indian Institute of Technology {c}",
                                f"Indian Institute of Technology, {c}"] + IIT_SHORT.get(c, [])
for c in IIM_CITIES:
    INSTITUTIONS[f"IIM {c}"] = [f"IIM-{c}", f"Indian Institute of Management {c}",
                                f"Indian Institute of Management, {c}"] + IIM_SHORT.get(c, [])

COMPANIES = {
    "Google": ["Google India", "Alphabet", "DeepMind", "Google DeepMind"],
    "Microsoft": ["Microsoft Research", "MSR"],
    "Amazon": ["AWS", "Amazon Web Services"],
    "Meta": ["Facebook"],
    "Apple": [], "Netflix": [], "Uber": [], "Airbnb": [], "Stripe": [], "LinkedIn": [],
    "Twitter": [], "Nvidia": ["NVIDIA"], "Intel": [], "Qualcomm": [], "Samsung": ["Samsung R&D"],
    "Adobe": [], "Oracle": [], "IBM": [], "Salesforce": [], "Cisco": [], "SAP": [], "VMware": [],
    "Visa": [], "Mastercard": [], "American Express": ["Amex"], "PayPal": [], "OpenAI": [],
    "Flipkart": [], "Myntra": [], "Swiggy": [], "Zomato": ["Eternal"], "Ola": ["Ola Cabs", "ANI Technologies"],
    "Paytm": ["One97"], "PhonePe": [], "Razorpay": [], "CRED": [], "Meesho": [], "Zepto": [],
    "Unacademy": [], "BYJU'S": ["Byju's", "BYJUS"], "Snapdeal": [], "OYO": ["OYO Rooms"],
    "Housing.com": [], "InMobi": [], "Freshworks": ["Freshdesk"], "Zoho": [], "Practo": [],
    "Dunzo": [], "Urban Company": ["UrbanClap"], "Directi": [], "Media.net": [], "MakeMyTrip": [],
    "Nykaa": [], "Lenskart": [], "Dream11": [], "Groww": [], "Zerodha": [], "Udaan": [],
    "ShareChat": [], "Postman": [], "BrowserStack": [], "Juspay": [], "Ather Energy": ["Ather"],
    "Delhivery": [], "PolicyBazaar": [], "Info Edge": ["Naukri"], "Quikr": [], "Jio": ["Reliance Jio"],
    "Reliance": ["Reliance Industries"], "Tata": ["Tata Group", "Tata Sons"], "Airtel": ["Bharti Airtel"],
    "Mahindra": [], "Bajaj": ["Bajaj Finserv", "Bajaj Finance"], "ITC": [], "Hindustan Unilever": ["HUL"],
    "Unilever": [], "Procter & Gamble": ["P&G"], "Infosys": [], "TCS": ["Tata Consultancy Services"],
    "Wipro": [], "HCL": [], "Accenture": [], "Deloitte": [], "EY": ["Ernst & Young"], "KPMG": [],
    "PwC": ["PricewaterhouseCoopers"],
    "McKinsey": ["McKinsey & Company"], "BCG": ["Boston Consulting Group"], "Bain": ["Bain & Company"],
    "Goldman Sachs": [], "Morgan Stanley": [], "J.P. Morgan": ["JPMorgan", "JP Morgan"],
    "Citi": ["Citibank", "Citigroup"], "HSBC": [], "Barclays": [], "Deutsche Bank": [],
    "Credit Suisse": [], "UBS": [], "BlackRock": [], "Tower Research": [], "Rocket Internet": [],
    "ICICI": ["ICICI Bank"], "HDFC": ["HDFC Bank"], "Kotak": ["Kotak Mahindra"], "Axis Bank": [],
    "ISRO": [], "DRDO": [],
}


def compile_patterns():
    """Return [(regex, canonical, type)], longest variants first so 'IIT Bombay' beats 'IIT'."""
    import re
    out = []
    for typ, table in (("institution", INSTITUTIONS), ("company", COMPANIES)):
        for canon, alts in table.items():
            for v in [canon] + alts:
                # Company names and short acronyms (ISB, DTU, CMU) must match case; so "visa" or
                # "bits" in ordinary text are not read as an employer or a college.
                flags = 0 if (typ == "company" or (v.isupper() and len(v) <= 5) or v == "BITS") else re.I
                pat = re.compile(r"(?<![\w-])" + re.escape(v) + r"(?![\w-])", flags)
                out.append((len(v), pat, canon, typ))
    out.sort(key=lambda x: -x[0])
    return [(p, c, t) for _, p, c, t in out]


def alias_rows():
    for typ, table in (("institution", INSTITUTIONS), ("company", COMPANIES)):
        for canon, alts in table.items():
            for v in [canon] + alts:
                yield canon, v, typ
