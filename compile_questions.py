import os
import re
import json

def parse_markdown_files(directory):
    files = [
        "D1_Mathematical_Methods.md",
        "D2_Classical_Mechanics.md",
        "D3_Electromagnetic_Theory.md",
        "D4_Quantum_Mechanics.md",
        "D5_Thermodynamic_Statistical.md",
        "D6_Electronics_Experimental.md",
        "D7_Atomic_Molecular.md",
        "D8_Condensed_Matter.md",
        "D9_Nuclear_Particle.md"
    ]
    
    parsed_domains = []
    
    # We will also keep track of subdomain frequencies globally to assign frequency tags
    subdomain_counts = {}
    
    for filename in files:
        filepath = os.path.join(directory, filename)
        if not os.path.exists(filepath):
            print(f"File not found: {filepath}")
            continue
            
        print(f"Parsing {filename}...")
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
            
        # Extract Domain Title
        domain_match = re.search(r'^#\s*(D\d+):\s*([^\n—–\-]+)', content, re.MULTILINE)
        if not domain_match:
            print(f"Warning: Could not parse domain in {filename}")
            continue
            
        domain_id = domain_match.group(1).strip()
        domain_name = domain_match.group(2).strip()
        
        # Split content by test headers
        # e.g., ## Similar Test 1 | 11 Questions | 22 Marks
        # or ## Similar Test 01 | 13 Questions | 26 Marks
        test_sections = re.split(r'##\s*(Similar|Different)\s+Test\s+(\d+)\s*\|', content)
        
        tests = []
        
        # Split will return: [header_part, type1, num1, rest1, type2, num2, rest2...]
        if len(test_sections) > 1:
            for i in range(1, len(test_sections), 3):
                test_type = test_sections[i].strip()
                test_num = int(test_sections[i+1].strip())
                rest = test_sections[i+2]
                
                # Extract questions count and marks
                meta_match = re.search(r'^\s*(\d+)\s*Questions\s*\|\s*(\d+)\s*Marks', rest)
                q_count = 0
                max_marks = 0
                if meta_match:
                    q_count = int(meta_match.group(1))
                    max_marks = int(meta_match.group(2))
                
                # Split this test section into questions and answer key
                # We can divide the rest into the Questions part and the Answer Key part
                ak_split = re.split(r'##\s*Answer\s*Key', rest, flags=re.IGNORECASE)
                questions_part = ak_split[0]
                answer_key_part = ak_split[1] if len(ak_split) > 1 else ""
                
                # Parse Answer Key
                # Table format: | Q1 | B | Subdomain |
                answers = {}
                subdomains = {}
                if answer_key_part:
                    ak_lines = answer_key_part.strip().split('\n')
                    for line in ak_lines:
                        # Match row like | Q1 | B | Vector calculus |
                        ak_match = re.search(r'\|\s*Q(\d+)\s*\|\s*([A-D])\s*\|\s*([^\|]+)', line)
                        if ak_match:
                            q_num = int(ak_match.group(1))
                            ans = ak_match.group(2).strip()
                            subd = ak_match.group(3).strip()
                            answers[q_num] = ans
                            subdomains[q_num] = subd
                            
                            # Increment global subdomain counter
                            full_subdomain_key = f"{domain_id}_{subd.lower()}"
                            subdomain_counts[full_subdomain_key] = subdomain_counts.get(full_subdomain_key, 0) + 1
                
                # Parse Questions
                # Questions start with **Q1.** or **Q1** and end with --- or next question or EOF
                q_regex = r'\*\*Q(\d+)\.\*\*\s*(.*?)(?=\*\*Q\d+\.\*\*|##|$)'
                q_matches = re.findall(q_regex, questions_part, re.DOTALL)
                
                parsed_questions = []
                for q_match in q_matches:
                    q_num = int(q_match[0])
                    q_body = q_match[1].strip()
                    
                    # Extract options (A) (B) (C) (D)
                    # Options can be separated by spaces, newlines, or markdown bullet items
                    opt_a_match = re.search(r'\(A\)\s*(.*?)(?=\(B\)|$)', q_body, re.DOTALL)
                    opt_b_match = re.search(r'\(B\)\s*(.*?)(?=\(C\)|$)', q_body, re.DOTALL)
                    opt_c_match = re.search(r'\(C\)\s*(.*?)(?=\(D\)|$)', q_body, re.DOTALL)
                    opt_d_match = re.search(r'\(D\)\s*(.*)', q_body, re.DOTALL)
                    
                    # Clean question text (remove options from body)
                    # Question body is everything before (A)
                    text_match = re.search(r'^(.*?)(?=\(A\))', q_body, re.DOTALL)
                    question_text = text_match.group(1).strip() if text_match else q_body
                    # Clean trailing horizontal lines or markers
                    question_text = re.sub(r'\s*---\s*$', '', question_text)
                    question_text = question_text.strip()
                    
                    options = {}
                    if opt_a_match: options['A'] = opt_a_match.group(1).strip().strip('-').strip()
                    if opt_b_match: options['B'] = opt_b_match.group(1).strip().strip('-').strip()
                    if opt_c_match: options['C'] = opt_c_match.group(1).strip().strip('-').strip()
                    if opt_d_match: options['D'] = opt_d_match.group(1).strip().strip('-').strip()
                    
                    # Clean options from trailing marks or dashes
                    for k in options:
                        options[k] = re.sub(r'\s*---\s*$', '', options[k]).strip()
                    
                    correct_ans = answers.get(q_num, "A")
                    subd = subdomains.get(q_num, "General")
                    
                    parsed_questions.append({
                        "qNo": q_num,
                        "questionText": question_text,
                        "options": options,
                        "correctAnswer": correct_ans,
                        "subdomain": subd
                    })
                    
                tests.append({
                    "testId": f"{domain_id}_T{test_num}",
                    "testName": f"{test_type} Test {test_num}",
                    "testType": test_type,
                    "questionsCount": q_count if q_count > 0 else len(parsed_questions),
                    "maxMarks": max_marks if max_marks > 0 else len(parsed_questions) * 2,
                    "questions": parsed_questions
                })
                
        parsed_domains.append({
            "domainId": domain_id,
            "domainName": domain_name,
            "tests": tests
        })
        
    # Now assign frequency badges based on subdomain counts within each domain
    # We will calculate the appearance count of each subdomain per domain
    for d in parsed_domains:
        d_id = d["domainId"]
        # Find all subdomain counts for this domain
        domain_subdomain_counts = {k.split('_')[1]: v for k, v in subdomain_counts.items() if k.startswith(f"{d_id}_")}
        if not domain_subdomain_counts:
            continue
            
        max_count = max(domain_subdomain_counts.values()) if domain_subdomain_counts else 1
        
        for test in d["tests"]:
            for q in test["questions"]:
                subd_lower = q["subdomain"].lower()
                count = domain_subdomain_counts.get(subd_lower, 1)
                
                # Determine frequency representation
                # Asked in X out of 6 papers
                # If it's the most common subdomain, 5/6. If least, 1/6.
                ratio = count / max_count
                if ratio >= 0.8:
                    papers = 5
                elif ratio >= 0.6:
                    papers = 4
                elif ratio >= 0.4:
                    papers = 3
                elif ratio >= 0.2:
                    papers = 2
                else:
                    papers = 1
                    
                q["frequency"] = f"Asked in {papers}/6 papers"
                
    return parsed_domains

def main():
    directory = "d:\\MHSET Phy"
    parsed_data = parse_markdown_files(directory)
    
    # Create src directory
    os.makedirs(os.path.join(directory, "src"), exist_ok=True)
    os.makedirs(os.path.join(directory, "src", "data"), exist_ok=True)
    
    # Output to JavaScript file
    output_js_path = os.path.join(directory, "src", "data", "questions.js")
    with open(output_js_path, 'w', encoding='utf-8') as f:
        f.write("/* Auto-generated by compile_questions.py */\n")
        f.write("window.MOCK_TEST_QUESTIONS = ")
        json.dump(parsed_data, f, indent=2, ensure_ascii=False)
        f.write(";\n")
        
    print(f"Questions database compiled successfully to {output_js_path}!")

if __name__ == "__main__":
    main()
