interface TabBarProps {
  activeTab: string;
  tabs: Array<{ id: string; label: string }>;
  onTabChange: (tabId: string) => void;
}

export function TabBar({ activeTab, tabs, onTabChange }: TabBarProps) {
  return (
    <div class="flex space-x-1 mb-5 bg-gray-100 rounded-lg p-1 w-fit">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          class={`px-5 py-2 rounded-md text-sm font-medium transition-all ${
            activeTab === tab.id ? 'tab-active' : 'tab-inactive'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
