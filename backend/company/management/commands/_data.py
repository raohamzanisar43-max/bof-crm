# Reference data read from the old CRM. No client data is stored here.
# id|name|action_id (0 = on/off, 2 = read/write)
FEATURES = {
    "Core": """14|Application|2;5999|Assign to Employee|0;216|All Link|2;215|Department Link|2;5998|Update KYC Rule|0
219|All Tags|2;218|Department Tags|2;342|New Tag|2;176|Campaigns|2;178|Rebates Report|2;49|IB Details Card|2;126|Enable Reporting|2
33|CC - Custom Email "Add New Email"|2;32|CC - Resend Email|2;42|CC: Comments Delete|2;41|CC: Comments Edit|2;40|Comments New|2
3|CC: Profile: View Client Portal Button|2;63|CC: Reminders Delete|2;62|CC: Reminders Edit|2;61|CC: Reminders New|2
79|CC: TA: Create New|2;365|CC: TA: Details: Change Password|2;77|CC: TA: Details: Reset Password|2;134|Link Trading Account|2
132|Unlink Trading Account|2;133|Server Configuration|2;117|Client Portal Access Reset|2;8|Client Portal Credentials|2
7040|Convert Lead To Client|2;125|Disable Client|2;8001|Edit Client Email|2;6002|Edit Sales Manager|2;6001|Update Client KYC Rule|2
160|Global Search Filter|2;10|New Client Page - Bulk Import|2;9|New Client Page - Single Client Form|2;25|New Documents|2;27|Deactivate|2
29|Export to PDF|2;116|Manual Verification|2;131|Send Welcome Email|2;8008|Send Email To Client|0;7060|Trader Experts|2;7061|Trader Follower|2
18|Credit|2;725|Credit - Credit In|2;718|Credit - Credit Out|2;11|Deposits|2;17|Document|2;16|Leverage|2;15|New Account|2;19|Payment|2;13|Transfer|2;12|Withdrawals|2
184|Link to PAMM Trader|2;183|UnLink From PAMM Trader|2;186|Enable PAMM Trader|2;187|PAMM List|2;310|PAMM Trader Process|2;7048|PAMM Dashboard|2
35|New Transaction Button|2;728|New Transaction Page|2;6050|Add New Currency|0;6051|Edit Currency|0""",
    "Operations": """43|Operations Dashboard Page|2;44|Sales Dashboard Page|2;6003|Silent Deposits|0;6004|Silent Withdrawals|0;6005|Silent Transfers|0
142|Employee List|2;73|New Operator Button|0;70|Operators List: Edit Operator|2;71|Operators List: Delete Operator|0;72|Operators List: View Operator CRM|0
8009|Change Operator Email|0;8011|Change Operator Password|2;8010|Change Operator Username|0;139|Departments|2;140|Login Reporting|2;226|Request Group|2
74|Platforms Page|2;209|Symbols Tab|2;753|Symbols Markup|2;141|Config|2;222|Clearing Account|2;320|Company Wallet|2;321|Revenue Wallet|2;9102|Invoices Page Wl|2
343|Task Notifications|2;344|New Reminders Notifications|2;375|Reminders Due Notification|2""",
    "Reports": """8003|Risk Reports|2;137|Custom Reporting|2;201|Access All Reports|2;172|Data: Accounts Report|2;173|Data: Clients Report|2
175|Data: IB Rebates|2;9103|Data: Revenue Report|2;171|Data: Transactions Report|2;179|Active Reminders|2;180|Completed Reminders|2""",
    "White Labels": """96|Access WhiteLabel CRM Button|2;113|CC: WL Tab|2;98|Owners Accounts Edit|2;100|Owners Accounts Delete|2;101|Owners Accounts New|2""",
}

LOOKUPS = {
    "outcome_status": ["Bad Data", "Call Rejected", "Client", "Dead", "Follow Up", "Interested", "No Answer", "Not Interested", "VoiceMail", "Whitelabel"],
    "outcome_type": ["Call", "Email", "Meeting", "Message"],
    "sales_status": [
        "No status", "No Answer", "not interested", "Demo Call", "Funded/Live", "Promo/Live", "Deleted", "Webinar Follow Up Call",
        "Application Approved", "First Follow Up Call", "Application Received", "Application Follow up Call", "Dead Lead", "Transfer to NIG", "Assigned",
    ],
}
LANGUAGES = [("ar", "عربي"), ("en", "English"), ("es", "Español")]
CURRENCIES = ["USD", "ZAR"]
# name, form, used as, required fields
DOCUMENT_TYPES = [
    ("ID", "document", "Both", []), ("Passport", "document", "Both", []), ("Proof of Address", "document", "Both", ["address"]),
    ("Driving Licence", "document", "Both", []), ("Other Documents", "document", "Both", []), ("Risk agreement", "document", "Both", []),
    ("Sumsub", "document", "Both", []), ("Credit Card", "payment", "Deposit", []), ("Wire Transfer", "payment", "Both", []),
    ("Crypto Funding (USDT)", "payment", "Deposit", []), ("Payok", "payment", "Deposit", []), ("Instant Payment PayRetailers", "payment", "Deposit", []),
    ("Instant Crypto Funding (USDT)", "payment", "Deposit", []), ("Crypto Withdrawal (USDT)", "payment", "Withdrawal", []), ("CoinKade", "payment", "Deposit", []),
    ("Bof asset managment psp", "payment", "Deposit", []), ("apcopay", "payment", "Deposit", []), ("Wire Transfer (USD)", "payment", "Both", []),
    ("Wire Transfer (ZAR)", "payment", "Both", []), ("Bof Pay Crypto", "payment", "Deposit", []), ("Bof Pay USD", "payment", "Deposit", []),
    ("Bof Pay ZAR", "payment", "Deposit", []), ("Bof Pay EUR", "payment", "Deposit", []), ("BOF Withdrawal USD", "payment", "Withdrawal", []),
    ("AO Pay - Online EFT", "payment", "Deposit", []), ("AO Pay - Offline EFT", "payment", "Deposit", []), ("AO Pay - Absa pay", "payment", "Deposit", []),
    ("AO Pay - Payshap", "payment", "Deposit", []), ("AO Pay - Nedbank", "payment", "Deposit", []),
]
# name, kind, sign
TRANSACTION_TYPES = [
    ("Deposit as Payment", "deposit", 1), ("Deposit as Credit", "credit", 1), ("Transfer from Account to Wallet", "transfer", 1),
    ("Withdrawal Reversal", "deposit", 1), ("Withdraw", "withdrawal", 1), ("Transfer from Wallet to Account", "transfer", 1),
    ("Credit Out", "credit", -1), ("Balance Correction In", "deposit", 1), ("Balance Correction Out", "withdrawal", 1),
    ("Transfer between Trading Accounts", "transfer", 1), ("Withdraw from IB Wallet", "withdrawal", 1), ("Transfer from IB wallet to Account", "transfer", 1),
    ("IB Balance Correction In", "deposit", 1), ("IB Balance Correction Out", "withdrawal", 1), ("Credit In", "credit", 1), ("Good Faith Credit", "credit", 1),
    ("Transfer to Other Client", "transfer", 1), ("PAMM Deposit", "transfer", 1), ("PAMM Withdrawal", "transfer", 1),
]
# name, kind, is_pamm, [(account type, currency, demo)]
PLATFORMS = [
    ("PAMM Performance", "PAMM", True, [("PAMM", "USD", False), ("Pamm ZAR", "ZAR", False)]),
    ("Wallet", "Wallet", False, [("Usd Wallet", "USD", False), ("ZAR Wallet", "ZAR", False)]),
    ("IB Wallet", "IB Wallet", False, [("USD", "USD", False), ("ZAR", "ZAR", False)]),
    ("Bof asset managment Platform", "MT5", False, [
        ("Standard", "USD", False), ("STD", "USD", False), ("VIP", "USD", False), ("ECN", "USD", False), ("STD C", "USD", False), ("VIP C", "USD", False),
        ("ECN C", "USD", False), ("STD ZAR", "ZAR", False), ("ECN ZAR", "ZAR", False), ("VIP ZAR", "ZAR", False), ("RAW", "USD", False), ("ECN AI", "USD", False),
        ("EVM", "USD", False), ("Demo", "USD", True), ("Demo Z", "ZAR", True),
    ]),
    ("BOF Asset Management Platform New", "MT5", False, [
        ("Standard", "USD", False), ("VIP", "USD", False), ("ECN", "USD", False), ("BOF STD C", "USD", False), ("BOF VIP C", "USD", False), ("BOF ECN C", "USD", False),
        ("Standard ZAR", "ZAR", False), ("VIP ZAR", "ZAR", False), ("ECN ZAR", "ZAR", False), ("ECN AI", "USD", False), ("Demo", "USD", True), ("DEMO ZAR", "ZAR", True),
    ]),
]
GROUPS = [
    "BOF_CPRO", "BOF_CVIP", "BOF_Standard", "BOF_VIP", "BOF_PRO", "BOF_CStandard", "BOF_DemoZ", "BOF_StandardZ", "BOF_VIPZ", "BOF_Demo", "BOF_PROZ",
    "BOF_EVM", "BOF_AI_ECN",
]
DEPARTMENTS = [
    ("Developpers Support", "Custom"), ("Managment", "Custom"), ("Operations", "Operation"), ("Owners", "Custom"), ("Owners-Dev-Support", "Custom"),
    ("Read-only", "Custom"), ("Sales", "Sales"), ("Support", "Custom"),
]
EMAIL_TYPES = ["No Answer", "Follow up", "KYC Follow Up", "KYC FOLLOW UP 2", "KYC FOLLOW UP 3", "KYC FOLLOW UP FINAL", "Prime Migration", "Account updates"]
SYMBOLS = [
    ("EURUSD", "FOREX", 100000, "0.00001"), ("GBPUSD", "FOREX", 100000, "0.00001"), ("USDJPY", "FOREX", 100000, "0.001"), ("USDZAR", "FOREX", 100000, "0.00001"),
    ("XAUUSD", "METAL", 100, "0.01"), ("XAGUSD", "METAL", 5000, "0.001"), ("US30", "CFD", 1, "1"), ("NAS100", "CFD", 1, "1"), ("AAPL", "STOCKS", 1, "0.01"),
]
REGIONS = ["Africa", "Asia", "Central America", "Europe", "Middle East", "North America", "Oceania", "Other", "South America"]
# name|ISO code|phone code|region
COUNTRIES = """\
Afghanistan|AF|+93|Asia
Aland Islands|AX|+358|Europe
Albania|AL|+355|Europe
Algeria|DZ|+213|Africa
American Samoa|AS|+1-684|Central America
Andorra|AD|+376|Europe
Angola|AO|+244|Africa
Antarctica|AQ|+672|Other
Antigua and Barbuda|AG|+1-268|Central America
Argentina|AR|+54|South America
Armenia|AM|+374|Asia
Aruba|AW|+297|Central America
Australia|AU|+61|Oceania
Austria|AT|+43|Europe
Azerbaijan|AZ|+994|Asia
Bahamas|BS|+1-242|Central America
Bahrain|BH|+973|Middle East
Bangladesh|BD|+880|Asia
Barbados|BB|+1-246|Central America
Belarus|BY|+375|Europe
Belgium|BE|+32|Europe
Belize|BZ|+501|Central America
Benin|BJ|+229|Africa
Bermuda|BM|+1-441|Central America
Bhutan|BT|+975|Asia
Bolivia|||South America
Bolivia, Plurinational State of|BO|+591|South America
Bosnia and Herzegovina|BA|+387|Europe
Botswana|BW|+267|Africa
Brazil|BR|+55|South America
Brunei Darussalam|BN|+673|Asia
Bulgaria|BG|+359|Europe
Burkina Faso|BF|+226|Africa
Burundi|BI|+257|Africa
Cambodia|KH|+855|Asia
Cameroon|CM|+237|Africa
Canada|CA|+1|North America
Cape Verde|CV|+238|Africa
Cayman Islands|KY|+1-345|Central America
Central African Republic|CF|+236|Africa
Chad|TD|+235|Africa
Chile|CL|+56|South America
China|CN|+86|Asia
Colombia|CO|+57|South America
Comoros|KM|+269|Africa
Congo|CG|+242|Africa
Congo, the Democratic Republic of the|CD|+243|Africa
Cook Islands|CK|+682|Oceania
Costa Rica|CR|+506|Central America
Côte d Ivoire|CI|+225|Africa
Croatia|HR|+385|Europe
Cuba|CU|+53|Central America
Curacao|CW|+599|Central America
Cyprus|CY|+357|Europe
Czech Republic|CZ|+420|Europe
Denmark|DK|+45|Europe
Djibouti|DJ|+253|Africa
Dominica|DM|+1-767|Central America
Dominican Republic|DO|+1-809 and|Central America
Ecuador|EC|+593|South America
Egypt|EG|+20|Africa
El Salvador|SV|+503|Central America
Equatorial Guinea|GQ|+240|Africa
Eritrea|ER|+291|Africa
Estonia|EE|+372|Europe
Ethiopia|ET|+251|Africa
Falkland Islands (Malvinas)|FK|+500|South America
Faroe Islands|FO|+298|Europe
Fiji|FJ|+679|Oceania
Finland|FI|+358|Europe
France|FR|+33|Europe
French Guiana|GF|+594|South America
French Polynesia|PF|+689|Oceania
Gabon|GA|+241|Africa
Gambia|GM|+220|Africa
Georgia|GE|+995|Europe
Germany|DE|+49|Europe
Ghana|GH|+233|Africa
Gibraltar|GI|+350|Europe
Greece|GR|+30|Europe
Greenland|GL|+299|Europe
Grenada|GD|+1-473|Central America
Guadeloupe|GP|+590|Central America
Guam|GU|+1-671|Oceania
Guatemala|GT|+502|Central America
Guinea|GN|+224|Africa
Guinea-Bissau|GW|+245|Africa
Guyana|GY|+592|South America
Haiti|HT|+509|Central America
Holy See (Vatican City State)|VA|+418|Europe
Honduras|HN|+504|Central America
Hong Kong|HK|+852|Asia
Hungary|HU|+36|Europe
Iceland|IS|+354|Europe
India|IN|+91|Asia
Indonesia|ID|+62|Asia
Iran, Islamic Republic of|IR|+98|Middle East
Iraq|IQ|+964|Middle East
Ireland|IE|+353|Europe
Isle of Man|IM|+44|Europe
Israel|IL|+972|Europe
Italy|IT|+39|Europe
Jamaica|JM|+1-876|Central America
Japan|JP|+81|Asia
Jordan|JO|+962|Middle East
Kazakhstan|KZ|+7|Asia
Kenya|KE|+254|Africa
Kiribati|KI|+686|Oceania
Korea, Democratic People's Republic of|KP|+850|Asia
Korea, Republic of|KR|+82|Asia
Kuwait|KW|+965|Middle East
Kyrgyzstan|KG|+996|Asia
Lao People's Democratic Republic|LA|+856|Asia
Latvia|LV|+371|Europe
Lebanon|LB|+961|Middle East
Lesotho|LS|+266|Africa
Liberia|LR|+231|Africa
Libya|LY|+218|Africa
Liechtenstein|LI|+423|Europe
Lithuania|LT|+370|Europe
Luxembourg|LU|+352|Europe
Macao|MO|+853|Asia
Macedonia, the Former Yugoslav Republic of|MK|+389|Europe
Madagascar|MG|+261|Africa
Malawi|MW|+265|Africa
Malaysia|MY|+60|Asia
Maldives|MV|+960|Asia
Mali|ML|+223|Africa
Malta|MT|+356|Europe
Marshall Islands|MH|+692|Oceania
Martinique|MQ|+596|Central America
Mauritania|MR|+222|Africa
Mauritius|MU|+230|Africa
Mayotte|YT|+269|Africa
Mexico|MX|+52|Central America
Micronesia, Federated States of|FM|+691|Oceania
Moldova, Republic of|MD|+373|Europe
Monaco|MC|+377|Europe
Mongolia|MN|+976|Asia
Montenegro|ME|+382|Europe
Morocco|MA|+212|Africa
Mozambique|MZ|+258|Africa
Myanmar|MM|+95|Asia
Namibia|NA|+264|Africa
Nauru|NR|+674|Oceania
Nepal|NP|+977|Asia
Netherlands|NL|+31|Europe
New Caledonia|NC|+687|Oceania
New Zealand|NZ|+64|Oceania
Nicaragua|NI|+505|Central America
Niger|NE|+227|Africa
Nigeria|NG|+234|Africa
Northern Mariana Islands|MP|+1-670|Oceania
Norway|NO|+47|Europe
Oman|OM|+968|Middle East
Other||000|Other
Pakistan|PK|+92|Asia
Palau|PW|+680|Oceania
Palestine, State of|PS|+970|Middle East
Panama|PA|+507|Central America
Papua New Guinea|PG|+675|Oceania
Paraguay|PY|+595|South America
Peru|PE|+51|South America
Philippines|PH|+63|Asia
Poland|PL|+48|Europe
Portugal|PT|+351|Europe
Puerto Rico|PR|+1-787 or|Central America
Qatar|QA|+974|Middle East
Réunion|RE|+262|Africa
Romania|RO|+40|Europe
Russia||+7|Europe
Russian Federation|RU|+7|Europe
Rwanda|RW|+250|Africa
Saint Kitts and Nevis|KN|+1-869|Central America
Saint Lucia|LC|+1-758|Central America
Saint Vincent and the Grenadines|VC|+1-784|Central America
Samoa|WS|+685|Oceania
San Marino|SM|+378|Europe
Sao Tome and Principe|ST|+239|Africa
Saudi Arabia|SA|+966|Middle East
Senegal|SN|+221|Africa
Serbia|RS|+381|Europe
Seychelles|SC|+248|Africa
Sierra Leone|SL|+232|Africa
Singapore|SG|+65|Asia
Slovakia|SK|+421|Europe
Slovenia|SI|+386|Europe
Solomon Islands|SB|+677|Oceania
Somalia|SO|+252|Africa
South Africa|ZA|+27|Africa
South Georgia and the South Sandwich Islands|GS|+500|South America
South Sudan|SS|+211|Africa
Spain|ES|+34|Europe
Sri Lanka|LK|+94|Asia
Sudan|SD|+249|Africa
Suriname|SR|+597|South America
Svalbard and Jan Mayen|SJ|+47|Europe
Swaziland|SZ|+268|Africa
Sweden|SE|+46|Europe
Switzerland|CH|+41|Europe
Syria|||Oceania
Syrian Arab Republic|SY|+963|Middle East
Taiwan|TW|+886|Asia
Tajikistan|TJ|+992|Asia
Tanzania, United Republic of|TZ|+255|Africa
Thailand|TH|+66|Asia
Timor-Leste|TL|+670|Asia
Togo|TG|+228|Africa
Tonga|TO|+676|Oceania
Trinidad and Tobago|TT|+1-868|Central America
Tunisia|TN|+216|Africa
Turkey|TR|+90|Middle East
Turkmenistan|TM|+993|Asia
Turks and Caicos Islands|TC|+1-649|Central America
Tuvalu|TV|+688|Oceania
Uganda|UG|+256|Africa
Ukraine|UA|+380|Europe
United Arab Emirates|AE|+971|Middle East
United Kingdom|GB|+44|Europe
United States|US|+1|North America
Uruguay|UY|+598|South America
Uzbekistan|UZ|+998|Asia
Vanuatu|VU|+678|Oceania
Venezuela|VE|+58|South America
Viet Nam|VN|+84|Asia
Virgin Islands, British|VG|+1|Central America
Virgin Islands, U.S.|VI|+1-284|Central America
Western Sahara|EH|+212|Africa
Yemen|YE|+967|Middle East
Zambia|ZM|+260|Africa
Zimbabwe|ZW|+263|Africa
"""
