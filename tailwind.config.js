/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: { colors: { brand: { 50:"#EAF1FB",100:"#D9E6F8",500:"#174EA6",600:"#123F87",700:"#10366F" }, mint:"#159B83", canvas:"#F4F6FA", ink:"#17243A" }, boxShadow: { soft:"0 8px 28px rgba(22,42,74,.07)" } } },
  plugins: []
};