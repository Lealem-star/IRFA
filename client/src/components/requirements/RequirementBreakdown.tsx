import React, { useState } from 'react';
import { ChevronDown, ChevronRight, MapPin } from 'lucide-react';
import { RequirementSubCity } from '../../utils/monthlyRequirement';

interface RequirementBreakdownProps {
  subCities: RequirementSubCity[];
}

const Liters = ({ value }: { value: number }) => (
  <span className="font-mono tabular-nums">{value.toLocaleString()} L</span>
);

export const RequirementBreakdown: React.FC<RequirementBreakdownProps> = ({ subCities }) => {
  const [expandedSubCities, setExpandedSubCities] = useState<Record<string, boolean>>({});
  const [expandedKebeles, setExpandedKebeles] = useState<Record<string, boolean>>({});

  if (subCities.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
        No Sub-City breakdown is available for this requirement.
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-200">
      {subCities.map((subCity) => {
        const subCityExpanded = expandedSubCities[subCity.id] === true;
        return (
          <section key={subCity.id}>
            <button
              type="button"
              aria-expanded={subCityExpanded}
              onClick={() =>
                setExpandedSubCities((previous) => ({
                  ...previous,
                  [subCity.id]: !previous[subCity.id],
                }))
              }
              className="grid w-full grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(78px,1fr))] items-center gap-2 px-3 py-3 text-left text-xs hover:bg-slate-50"
            >
              <span className="flex min-w-0 items-center gap-2 font-semibold text-[#12315B]">
                {subCityExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <span className="truncate">{subCity.name}</span>
              </span>
              <span className="text-right text-slate-600">{subCity.farmerCount} farmers</span>
              <span className="text-right text-slate-600">{subCity.dieselLiters.toLocaleString()} L</span>
              <span className="text-right text-slate-600">{subCity.benzeneLiters.toLocaleString()} L</span>
              <span className="text-right font-semibold text-slate-800">{subCity.totalLiters.toLocaleString()} L</span>
            </button>

            {subCityExpanded && (
              <div className="bg-slate-50/70">
                {subCity.kebeles.length === 0 ? (
                  <p className="px-10 py-3 text-xs text-slate-500">No Kebele rows are available.</p>
                ) : (
                  subCity.kebeles.map((kebele) => {
                    const kebeleExpanded = expandedKebeles[kebele.id] === true;
                    return (
                      <div key={kebele.id} className="border-t border-slate-200/80">
                        <button
                          type="button"
                          aria-expanded={kebeleExpanded}
                          onClick={() =>
                            setExpandedKebeles((previous) => ({
                              ...previous,
                              [kebele.id]: !previous[kebele.id],
                            }))
                          }
                          className="grid w-full grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(78px,1fr))] items-center gap-2 px-3 py-2.5 pl-8 text-left text-xs hover:bg-white"
                        >
                          <span className="flex min-w-0 items-center gap-2 font-medium text-slate-700">
                            {kebeleExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <span className="truncate">{kebele.name}</span>
                          </span>
                          <span className="text-right text-slate-500">{kebele.farmerCount} farmers</span>
                          <span className="text-right text-slate-500">{kebele.dieselLiters.toLocaleString()} L</span>
                          <span className="text-right text-slate-500">{kebele.benzeneLiters.toLocaleString()} L</span>
                          <span className="text-right font-medium text-slate-700">{kebele.totalLiters.toLocaleString()} L</span>
                        </button>

                        {kebeleExpanded &&
                          (kebele.farmers.length === 0 ? (
                            <p className="px-14 py-3 text-xs text-slate-500">No farmers in this Kebele.</p>
                          ) : (
                            <div className="overflow-x-auto border-t border-slate-200 bg-white">
                              <table className="w-full min-w-[690px] text-left text-xs">
                                <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                                  <tr>
                                    <th className="px-4 py-2 pl-12">Farmer</th>
                                    <th className="px-3 py-2">Farmer ID</th>
                                    <th className="px-3 py-2">Fuel type</th>
                                    <th className="px-3 py-2 text-right">Monthly quota</th>
                                    <th className="px-3 py-2">Assigned station</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {kebele.farmers.map((farmer) => (
                                    <tr key={farmer.id} className="text-slate-700">
                                      <td className="px-4 py-2 pl-12 font-medium">{farmer.farmerName}</td>
                                      <td className="px-3 py-2 font-mono text-gov-blue">{farmer.farmerCode}</td>
                                      <td className="px-3 py-2">{farmer.fuelTypeName}</td>
                                      <td className="px-3 py-2 text-right"><Liters value={farmer.quotaLiters} /></td>
                                      <td className="px-3 py-2">
                                        <span className="inline-flex items-center gap-1">
                                          <MapPin size={12} className="shrink-0 text-gov-blue" />
                                          {farmer.assignedStation}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ))}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
