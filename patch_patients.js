const fs = require('fs');
let file = fs.readFileSync('src/pages/Patients.tsx', 'utf8');

if (!file.includes('useSearchParams')) {
  file = file.replace("import { Link } from 'react-router-dom';", "import { Link, useSearchParams } from 'react-router-dom';\nimport { useEffect } from 'react';");
}

if (!file.includes('searchParams.get')) {
  file = file.replace(
    "const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);",
    "const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);\n  const [searchParams] = useSearchParams();\n  useEffect(() => {\n    const id = searchParams.get('id');\n    if (id) {\n      const p = patients.find(x => x.id === id);\n      if (p) setSelectedPatient(p);\n    }\n  }, [searchParams, patients]);"
  );
}

fs.writeFileSync('src/pages/Patients.tsx', file);
