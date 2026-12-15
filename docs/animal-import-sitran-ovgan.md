# Importación de censos SITRAN/OVGAN

## Evidencia revisada

- A captura analizada corresponde a un CSV separado por comas con la cabecera `Crotal/NPU,Sexo,Raza,Nacemento,,Expl. Nacem.,Crotal da nai`: tiene una quinta columna sin nombre, que debe conservarse sin desplazar las columnas siguientes.
- El [manual oficial de OVGAN v04.00](https://ovmediorural.xunta.gal/sites/default/files/auxiliar/OVGAN_MU_v.04.00.pdf) indica que las hojas de cálculo generadas por el sistema usan XLSX y que la consulta «Censo a unha data» permite generar un informe PDF o Excel.
- Un [informe de censo publicado por la Xunta](https://mediorural.xunta.gal/sites/default/files/temas/agricultura/7_7-CENSO-A-03-01-2025-GANADERIA-LISTE-SL.pdf) muestra el esquema de animales identificados: `Crotal/NPU`, `Especie`, `Sexo`, `Raza`, `Nacemento`, `Expl. Nacem.`, `Crotal da nai` y `Data vacinación lingua azul`. También muestra valores de sexo `Vaca` y `Macho` y fechas `DD/MM/YYYY`.
- La [página oficial de SITRAN del MAPA](https://www.mapa.gob.es/es/ganaderia/temas/trazabilidad-animal/sitran/) describe SITRAN como una base distribuida que comunica los registros autonómicos; no publica un único contrato CSV para todas las comunidades. Su informe público se ofrece en XLSX.

- La [documentación de Excel sobre TXT/CSV](https://support.microsoft.com/en-us/excel/save-a-workbook-to-text-format-txt-or-csv) distingue CSV separado por coma, texto separado por tabuladores y Unicode Text; la [guía de UTF-8](https://support.microsoft.com/en-us/excel/opening-csv-utf-8-files-correctly-in-excel) explica el papel del BOM.

## Compatibilidad implementada

| Capa | Variantes cubiertas |
| --- | --- |
| Archivo | `.csv`, `.xlsx`, `.xls` |
| Codificación CSV | UTF-8, UTF-8 con BOM, UTF-16 LE/BE con o sin BOM, Windows-1252 como fallback |
| Separador | coma, punto y coma, tabulador y barra vertical |
| Directiva | `sep=,`, `sep=;`, `sep=\t` y `sep=|` |
| Líneas | LF, CRLF y CR |
| Sintaxis | campos entrecomillados, comillas escapadas, celdas vacías y columnas adicionales |
| Cabecera | preámbulos y filas vacías antes de la cabecera; `Crotal/NPU`, `Crotal`, `NPU`, identificadores electrónicos, `Sexo`, `Raza`, `Nacemento/Nacimiento`, explotación de nacimiento y crotal de la madre |
| Sexo | `Femia`, `Hembra`, `Vaca`, `Female`, `F`, `Macho`, `Male`, `M` y categorías equivalentes habituales |
| Fechas | `DD/MM/YYYY`, `DD-MM-YYYY`, `DD.MM.YYYY`, ISO y seriales de Excel |
| Excel | lectura de la hoja con cabecera reconocible y conversión al mismo parser que CSV |

La previsualización del navegador y la acción de servidor usan ahora el mismo lector de archivos. El límite por defecto del parser de animales pasa a 10.000 filas para no truncar censos medianos de forma silenciosa.

## Límite de la garantía

Sin el archivo exacto del cliente ni una especificación privada del exportador no se puede garantizar un fichero propietario sin cabecera, de ancho fijo, un PDF renombrado como CSV o una plantilla con cabeceras partidas en varias filas. Esos casos deben dar un error de columnas no reconocidas, no importar datos incorrectos.
