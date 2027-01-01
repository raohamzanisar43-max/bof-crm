"""
The questionnaire. Step 1 follows the live portal. Steps 2 and 3 are the same placeholder questions as in the CRM
(Clients Center > Application): replace them in both places once compliance confirms the real ones.
(key, label, type or choices, required)
"""
from datetime import date

from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError

YES_NO = ["YES", "NO"]
SECTIONS = {
    "personal": [
        ("first_name", "First name", "text", True), ("middle_name", "Middle name", "text", False), ("last_name", "Last name", "text", True),
        ("joint_first_name", "Joint first name", "text", False), ("joint_last_name", "Joint last name", "text", False),
        ("date_of_birth", "Date of birth", "date", True), ("phone", "Primary phone number", "text", False),
        ("second_phone", "Second phone number", "text", False), ("referral", "Referral", "text", False),
        ("address", "Current Address", "text", False), ("city", "City", "text", False), ("country", "Country", "country", True),
        ("state", "State/Province", "text", False), ("zipcode", "Postal/Zip code", "text", False), ("education", "Level of education", "text", False),
        ("us_citizen", "U.S. citizenship or lawful permanent resident (green card) status", YES_NO, True),
        ("us_birthplace", "A U.S. birthplace (or certificate of incorporation for a legal entity)", YES_NO, True),
        ("us_address", "A U.S. residence or correspondence address (including a U.S. P.O. box)", YES_NO, True),
        ("us_instructions", "Standing instructions to transfer funds to a U.S. account, or directions regularly received from a U.S. address", YES_NO, True),
        ("us_care_of", "An in care of address or hold mail address in the U.S.", YES_NO, True),
        ("us_attorney", "A power of attorney or signatory authority granted to a person with a U.S. address", YES_NO, True),
    ],
    "funding": [
        ("annual_income", "Annual income", "text", True), ("net_worth", "Net worth", "text", True),
        ("source_of_funds", "Source of funds", ["Salary", "Savings", "Business", "Investments", "Inheritance", "Other"], True),
        ("expected_deposit", "Expected deposit", "text", True),
    ],
    "experience": [
        ("years", "Years of experience", ["None", "Less than 1", "1 - 3", "More than 3"], True), ("products", "Products traded", "text", False),
        ("frequency", "Trading frequency", ["Daily", "Weekly", "Monthly", "Never"], True),
        ("risk", "Understands the risk of leveraged products", ["Yes", "No"], True),
    ],
}


def schema():
    return {
        name: [{"key": k, "label": label, "type": "select" if isinstance(kind, list) else kind, "options": kind if isinstance(kind, list) else [], "required": req}
               for k, label, kind, req in fields]
        for name, fields in SECTIONS.items()
    }


def clean(section, answers):
    if section not in SECTIONS:
        raise ValidationError("Unknown section.")
    if not isinstance(answers, dict):
        raise ValidationError("Send the answers as an object.")
    result, errors = {}, {}
    for key, _, kind, required in SECTIONS[section]:
        value = str(answers.get(key) or "").strip()
        if not value:
            if required:
                errors[key] = "This field is required."
            continue
        if len(value) > 255:
            errors[key] = "Use at most 255 characters."
        elif isinstance(kind, list) and value not in kind:
            errors[key] = "Choose one of the options."
        elif kind == "date":
            try:
                born = parse_date(value)
            except ValueError:
                born = None
            today = date.today()
            if born is None or born.year < 1900 or born > today:
                errors[key] = "Enter a valid date."
            elif today.year - born.year - ((today.month, today.day) < (born.month, born.day)) < 18:
                errors[key] = "You must be at least 18 years old."
        result[key] = value
    if errors:
        raise ValidationError(errors)
    return result
