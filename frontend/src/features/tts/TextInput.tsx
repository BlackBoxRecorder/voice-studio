interface TextInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function TextInput({ value, onChange }: TextInputProps) {
  return (
    <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm">
      <h3 class="text-sm font-semibold text-gray-700 mb-3">输入文本</h3>
      <textarea
        value={value}
        onInput={(e) => onChange((e.target as HTMLTextAreaElement).value)}
        class="w-full h-44 border border-gray-200 rounded-lg p-3 outline-none focus:border-primary-500 text-sm resize-none bg-white"
        placeholder="请输入要转换的文本..."
      />
    </div>
  );
}
