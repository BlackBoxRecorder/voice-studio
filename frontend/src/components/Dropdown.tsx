import { useState, useRef, useEffect } from "preact/hooks";
import type { VNode } from "preact";

interface DropdownProps<T> {
  options: T[];
  value: T | null;
  onChange: (value: T) => void;
  renderLabel: (option: T) => string;
  getKey: (option: T) => string;
  placeholder?: string;
  disabled?: boolean;
}

function DropdownInner<T>({
  options,
  value,
  onChange,
  renderLabel,
  getKey,
  placeholder = "请选择",
  disabled = false,
}: DropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [isOpen]);

  const handleSelect = (option: T) => {
    onChange(option);
    setIsOpen(false);
  };

  const displayText = value ? renderLabel(value) : placeholder;

  return (
    <div ref={containerRef} class="relative inline-block min-w-[200px]">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        class={`w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white flex items-center justify-between gap-2 outline-none transition-colors ${
          disabled
            ? "opacity-50 cursor-not-allowed"
            : "hover:border-gray-300 focus:border-primary-500"
        }`}
      >
        <span class={value ? "text-gray-700" : "text-gray-400"}>
          {displayText}
        </span>
        <svg
          class={`w-3.5 h-3.5 text-gray-400 flex-shrink-0 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {isOpen && (
        <div class="absolute top-full left-0 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg z-40 max-h-60 overflow-y-auto">
          {options.length === 0 ? (
            <div class="px-3 py-2 text-sm text-gray-400">暂无选项</div>
          ) : (
            options.map((option) => {
              const key = getKey(option);
              const isSelected = value ? getKey(value) === key : false;
              return (
                <div
                  key={key}
                  onClick={() => handleSelect(option)}
                  class={`px-3 py-2 text-sm cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-primary-50 text-primary-700 font-medium"
                      : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {renderLabel(option)}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

// 导出时做类型强制转换，因为 preact 的函数组件不支持泛型语法直接声明
export const Dropdown = DropdownInner as <T>(
  props: DropdownProps<T>,
) => VNode | null;
