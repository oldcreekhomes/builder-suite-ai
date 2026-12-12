import { useState, useCallback, useEffect, useRef } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { StructuredAddressInput } from "@/components/StructuredAddressInput";
import { CostCodeSelector } from "@/components/companies/CostCodeSelector";
import { ServiceAreaSelector } from "@/components/companies/ServiceAreaSelector";
import { InsuranceContent } from "@/components/companies/CompanyInsuranceSection";
import { ExtractedInsuranceData } from "@/components/companies/InsuranceCertificateUpload";
import { InlineRepresentativeForm, InlineRepresentativeFormRef, InlineRepresentativeData } from "@/components/companies/InlineRepresentativeForm";
import { useGooglePlaces } from "@/hooks/useGooglePlaces";
import { useDuplicateCompanyDetection } from "@/hooks/useDuplicateCompanyDetection";
import { DuplicateCompanyWarning } from "@/components/companies/DuplicateCompanyWarning";
import { Search, HelpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Json } from "@/integrations/supabase/types";
import { getCompanyServiceAreasOrDefault, normalizeServiceAreas } from "@/lib/serviceArea";
import {
  getCompanyRequirementErrors,
  getRequiredCompanyFieldLabels,
} from "@/lib/companyRequirements";

// Helper function to parse address components from Google Places
const parseAddressComponents = (addressComponents: google.maps.GeocoderAddressComponent[] | undefined) => {
  const result = {
    address_line_1: '',
    city: '',
    state: '',
    zip_code: '',
  };

  if (!addressComponents) return result;

  let streetNumber = '';
  let route = '';

  addressComponents.forEach((component) => {
    const types = component.types;
    if (types.includes('street_number')) {
      streetNumber = component.long_name;
    } else if (types.includes('route')) {
      route = component.long_name;
    } else if (types.includes('locality')) {
      result.city = component.long_name;
    } else if (types.includes('administrative_area_level_1')) {
      result.state = component.short_name;
    } else if (types.includes('postal_code')) {
      result.zip_code = component.long_name;
    }
  });

  result.address_line_1 = [streetNumber, route].filter(Boolean).join(' ');
  return result;
};

// Required-field rules live in src/lib/companyRequirements.ts and are applied
// in onSubmit, so both company dialogs share one rule set.
const companySchema = z.object({
  company_name: z.string(),
  company_type: z.string(),
  engagement_type: z.enum(["trade_partner", "supplier"]).default("trade_partner"),
  address_line_1: z.string().optional(),
  address_line_2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zip_code: z.string().optional(),
  phone_number: z.string().optional(),
  website: z.string().optional(),
});

type CompanyFormData = z.infer<typeof companySchema>;

interface AddCompanyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialCompanyName?: string;
  initialData?: {
    phone_number?: string;
    address_line_1?: string;
    address_line_2?: string;
    city?: string;
    state?: string;
    zip_code?: string;
    website?: string;
  };
  onCompanyCreated?: (companyId: string, companyName: string) => void;
}

export function AddCompanyDialog({ 
  open, 
  onOpenChange, 
  initialCompanyName,
  initialData,
  onCompanyCreated,
}: AddCompanyDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedCostCodes, setSelectedCostCodes] = useState<string[]>([]);
  const [selectedServiceAreas, setSelectedServiceAreas] = useState<string[]>([]);
  const [costCodeError, setCostCodeError] = useState<string>("");
  const [serviceAreaError, setServiceAreaError] = useState<string>("");
  const [extractedInsuranceData, setExtractedInsuranceData] = useState<ExtractedInsuranceData | null>(null);
  const [pendingInsuranceFilePath, setPendingInsuranceFilePath] = useState<string | null>(null);
  
  // Representative state
  const [representativeError, setRepresentativeError] = useState<string>("");
  const representativeFormRef = useRef<InlineRepresentativeFormRef>(null);

  // Get current user's home builder ID for insurance upload
  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      
      const { data: userDetails } = await supabase
        .from('users')
        .select('home_builder_id')
        .eq('id', user.id)
        .single();
      
      return {
        id: user.id,
        homeBuilder: userDetails?.home_builder_id || user.id
      };
    },
  });
  

  const form = useForm<CompanyFormData>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      company_name: initialCompanyName || "",
      company_type: "Subcontractor",
      engagement_type: "trade_partner",
      address_line_1: initialData?.address_line_1 || "",
      address_line_2: initialData?.address_line_2 || "",
      city: initialData?.city || "",
      state: initialData?.state || "",
      zip_code: initialData?.zip_code || "",
      phone_number: initialData?.phone_number || "",
      website: initialData?.website || "",
    },
  });

  const engagementType = form.watch("engagement_type");
  const isSupplier = engagementType === "supplier";
  const [addressLine1, city, state] = form.watch(["address_line_1", "city", "state"]);
  const companyServiceAreas = getCompanyServiceAreasOrDefault({
    service_areas: selectedServiceAreas,
    address_line_1: addressLine1,
    city,
    state,
  });

  // Handle place selection from Google Places
  const handlePlaceSelected = useCallback((place: google.maps.places.PlaceResult) => {
    if (place.name) {
      form.setValue("company_name", place.name);
    }
    
    // Parse address components
    const addressData = parseAddressComponents(place.address_components);
    if (addressData.address_line_1) {
      form.setValue("address_line_1", addressData.address_line_1);
    }
    if (addressData.city) {
      form.setValue("city", addressData.city);
    }
    if (addressData.state) {
      form.setValue("state", addressData.state);
    }
    if (addressData.zip_code) {
      form.setValue("zip_code", addressData.zip_code);
    }
    
    // Set phone number
    if (place.formatted_phone_number) {
      form.setValue("phone_number", place.formatted_phone_number);
    }
    
    // Set website
    if (place.website) {
      form.setValue("website", place.website);
    }
  }, [form]);

  // Initialize Google Places autocomplete on the company name field
  const { companyNameRef, isGoogleLoaded } = useGooglePlaces(open, handlePlaceSelected);

  // Watch company name for duplicate detection
  const watchedCompanyName = form.watch("company_name");
  const { potentialDuplicates, isChecking: isCheckingDuplicates } = useDuplicateCompanyDetection(
    watchedCompanyName,
    { table: 'companies' }
  );
  // Update form values when initialCompanyName or initialData changes
  useEffect(() => {
    if (initialCompanyName) {
      form.setValue("company_name", initialCompanyName);
    }
    if (initialData) {
      if (initialData.phone_number) form.setValue("phone_number", initialData.phone_number);
      if (initialData.address_line_1) form.setValue("address_line_1", initialData.address_line_1);
      if (initialData.address_line_2) form.setValue("address_line_2", initialData.address_line_2);
      if (initialData.city) form.setValue("city", initialData.city);
      if (initialData.state) form.setValue("state", initialData.state);
      if (initialData.zip_code) form.setValue("zip_code", initialData.zip_code);
      if (initialData.website) form.setValue("website", initialData.website);
    }
  }, [initialCompanyName, initialData, form]);

  // Memoize the cost codes change handler to prevent infinite re-renders
  const handleCostCodesChange = useCallback((costCodes: string[]) => {
    setSelectedCostCodes(costCodes);
    // Clear error when cost codes are selected
    if (costCodes.length > 0) {
      setCostCodeError("");
    }
  }, []);
  // Handler for extracted insurance data (receives file path for new companies)
  const handleExtractedDataChange = useCallback((data: ExtractedInsuranceData | null, filePathOrId: string | null) => {
    setExtractedInsuranceData(data);
    setPendingInsuranceFilePath(filePathOrId);
  }, []);

  const createCompanyMutation = useMutation({
    mutationFn: async (payload: CompanyFormData & { 
      repData?: InlineRepresentativeData;
      homeBuilderIdToUse?: string;
    }) => {
      const { repData, homeBuilderIdToUse: passedHomeBuilderId, ...data } = payload;
      
      console.log('Creating company with data:', data);
      const { data: { user } } = await supabase.auth.getUser();
      console.log('Current user:', user);
      if (!user) throw new Error('User not authenticated');

      // Get user details to determine home_builder_id
      const { data: userDetails } = await supabase
        .from('users')
        .select('role, home_builder_id')
        .eq('id', user.id)
        .single();

      // Use passed homeBuilderIdToUse, or calculate it
      const homeBuilderIdToUse = passedHomeBuilderId || userDetails?.home_builder_id || user.id;

      // Check for duplicate company name (case-insensitive)
      const { data: existingCompany } = await supabase
        .from('companies')
        .select('id, company_name')
        .eq('home_builder_id', homeBuilderIdToUse)
        .ilike('company_name', data.company_name.trim())
        .maybeSingle();

      if (existingCompany) {
        throw new Error(`A company named "${existingCompany.company_name}" already exists`);
      }

      const insertData = {
        company_name: data.company_name.trim(),
        company_type: data.company_type,
        engagement_type: data.engagement_type,
        address_line_1: data.address_line_1 || null,
        address_line_2: data.address_line_2 || null,
        city: data.city || null,
        state: data.state || null,
        zip_code: data.zip_code || null,
        // Build legacy address field for compatibility
        address: [
          data.address_line_1,
          data.address_line_2,
          data.city,
          data.state,
          data.zip_code
        ].filter(Boolean).join(', ') || null,
        phone_number: data.phone_number || null,
        website: data.website || null,
        home_builder_id: homeBuilderIdToUse,
        service_areas: getCompanyServiceAreasOrDefault({
          service_areas: selectedServiceAreas,
          state: data.state,
          city: data.city,
          address_line_1: data.address_line_1,
        }),
      };
      console.log('Inserting company data:', insertData);

      const { data: company, error: companyError } = await supabase
        .from('companies')
        .insert(insertData)
        .select()
        .single();
      
      console.log('Insert result:', { company, error: companyError });
      
      if (companyError) throw companyError;

      // Associate selected cost codes
      if (selectedCostCodes.length > 0) {
        const costCodeAssociations = selectedCostCodes.map(costCodeId => ({
          company_id: company.id,
          cost_code_id: costCodeId,
        }));

        const { error: costCodeError } = await supabase
          .from('company_cost_codes')
          .insert(costCodeAssociations);

        if (costCodeError) throw costCodeError;
      }

      // Save extracted insurance data if available
      if (extractedInsuranceData && extractedInsuranceData.coverages.length > 0) {
        for (const coverage of extractedInsuranceData.coverages) {
          if (!coverage.expiration_date) continue;
          
          const { error: insuranceError } = await supabase
            .from('company_insurances')
            .insert({
              company_id: company.id,
              insurance_type: coverage.type,
              expiration_date: coverage.expiration_date,
              policy_number: coverage.policy_number || null,
              carrier_name: coverage.insurer_name || null,
              home_builder_id: homeBuilderIdToUse,
            });
          
          if (insuranceError) throw insuranceError;
        }
      }

      // Insert representative (passed via mutation payload) BEFORE returning
      if (repData) {
        const { error: repError } = await supabase
          .from('company_representatives')
          .insert({
            first_name: repData.first_name,
            last_name: repData.last_name || null,
            email: repData.email,
            phone_number: repData.phone_number || null,
            title: repData.title,
            receive_bid_notifications: repData.receive_bid_notifications,
            receive_schedule_notifications: repData.receive_schedule_notifications,
            receive_po_notifications: repData.receive_po_notifications,
            service_areas: normalizeServiceAreas(repData.service_areas).length > 0
              ? normalizeServiceAreas(repData.service_areas)
              : company.service_areas,
            company_id: company.id,
            home_builder_id: homeBuilderIdToUse,
          });

        if (repError) {
          console.error('Error creating representative:', repError);
          throw new Error('Company created but failed to add representative');
        }
      }

      // Create pending upload record with the new company_id (for audit trail)
      if (pendingInsuranceFilePath && extractedInsuranceData) {
        const { data: { user: currentAuthUser } } = await supabase.auth.getUser();
        await supabase.from('pending_insurance_uploads').insert([{
          company_id: company.id,
          file_name: pendingInsuranceFilePath.split('/').pop() || 'certificate.pdf',
          file_path: pendingInsuranceFilePath,
          file_size: 0,
          content_type: 'application/pdf',
          status: 'completed',
          owner_id: homeBuilderIdToUse,
          uploaded_by: currentAuthUser?.id || user.id,
          extracted_data: JSON.parse(JSON.stringify(extractedInsuranceData)) as Json,
        }]);
      }

      return company;
    },
    onSuccess: async (company) => {
      // Force immediate refetch to ensure all data displays correctly
      await queryClient.refetchQueries({ queryKey: ['companies'] });
      await queryClient.refetchQueries({ queryKey: ['representatives'] });
      await queryClient.refetchQueries({ queryKey: ['company-representatives'] });
      queryClient.invalidateQueries({ queryKey: ["onboarding-live-checks"] });
      
      toast({
        title: "Success",
        description: "Company created successfully",
      });
      
      // Call the callback if provided (for bill linking)
      if (onCompanyCreated) {
        onCompanyCreated(company.id, company.company_name);
      }
      
      // Reset form and state
      form.reset();
      setSelectedCostCodes([]);
      setSelectedServiceAreas([]);
      setExtractedInsuranceData(null);
      setPendingInsuranceFilePath(null);
      representativeFormRef.current?.reset();
      setRepresentativeError("");
      onOpenChange(false);
    },
    onError: (error: Error) => {
      console.error('Error creating company:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to create company",
        variant: "destructive",
      });
    },
  });

  const onSubmit = async (data: CompanyFormData) => {
    const supplierMode = data.engagement_type === "supplier";

    const requirementErrors = getCompanyRequirementErrors({
      engagementType: data.engagement_type,
      companyName: data.company_name,
      companyType: data.company_type,
      serviceAreas: selectedServiceAreas,
      addressLine1: data.address_line_1,
    });
    setServiceAreaError(requirementErrors.service_areas ?? "");
    (["company_name", "company_type", "address_line_1"] as const).forEach((field) => {
      const message = requirementErrors[field];
      if (message) form.setError(field, { message });
      else form.clearErrors(field);
    });
    if (Object.keys(requirementErrors).length > 0) {
      toast({
        title: "Missing required information",
        description: `Please fill in: ${getRequiredCompanyFieldLabels(data.engagement_type).join(", ")}.`,
        variant: "destructive",
      });
      return;
    }

    // Validate cost codes (only required for trade partners)
    if (!supplierMode && selectedCostCodes.length === 0) {
      setCostCodeError("Associated cost codes are required");
      toast({
        title: "Error",
        description: "Please select at least one cost code",
        variant: "destructive",
      });
      return;
    }

    // Representative is only required for trade partners
    let repData: InlineRepresentativeData | undefined;
    if (!supplierMode) {
      if (!representativeFormRef.current) {
        setRepresentativeError("Please fill in the representative information");
        toast({
          title: "Representative Required",
          description: "Please fill in the representative information.",
          variant: "destructive",
        });
        return;
      }

      const isValid = await representativeFormRef.current.validate();
      if (!isValid) {
        setRepresentativeError("Please fill in all required representative fields");
        toast({
          title: "Representative Required",
          description: "Please fill in First Name, Email, Title, and Service Areas for the representative.",
          variant: "destructive",
        });
        return;
      }

      repData = representativeFormRef.current.getValues();
    }

    // Get user info for determining home_builder_id
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast({
        title: "Error",
        description: "User not authenticated",
        variant: "destructive",
      });
      return;
    }

    const { data: userDetails } = await supabase
      .from('users')
      .select('role, home_builder_id')
      .eq('id', user.id)
      .single();

    const homeBuilderIdToUse = userDetails?.home_builder_id || user.id;
    
    // Clear errors and submit with representative data included
    setCostCodeError("");
    setRepresentativeError("");
    
    // Pass representative data directly to the mutation
    createCompanyMutation.mutate({
      ...data,
      repData,
      homeBuilderIdToUse,
    });
  };

  // Reset state when dialog closes
  const handleOpenChange = useCallback((newOpen: boolean) => {
    if (!newOpen) {
      // Reset form and selections when closing
      form.reset();
      setSelectedCostCodes([]);
      setSelectedServiceAreas([]);
      setCostCodeError("");
      setServiceAreaError("");
      setExtractedInsuranceData(null);
      setPendingInsuranceFilePath(null);
      representativeFormRef.current?.reset();
      setRepresentativeError("");
    }
    onOpenChange(newOpen);
  }, [onOpenChange, form]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Add New Company</DialogTitle>
        </DialogHeader>
        
        <p className="text-sm text-muted-foreground">
          <span className="text-destructive">*</span> Required: {getRequiredCompanyFieldLabels(isSupplier ? "supplier" : "trade_partner").join(", ")}
        </p>

        <ScrollArea className="max-h-[calc(90vh-120px)] pr-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 px-1">
              {/* Engagement Type selector (compact) */}
              <FormField
                control={form.control}
                name="engagement_type"
                render={({ field }) => (
                  <FormItem className="space-y-0 py-1">
                    <TooltipProvider delayDuration={150}>
                      <div className="flex items-center gap-3 flex-wrap">
                        <FormLabel className="text-sm font-semibold m-0">
                          How will you work with this company? <span className="text-destructive">*</span>
                        </FormLabel>
                        <div className="flex gap-2">
                          {[
                            { value: "trade_partner", label: "Trade Partner", desc: "Subcontractors & vendors we bid, send POs, and notify (e.g. plumber, electrician). Requires a contact." },
                            { value: "supplier", label: "General Payee", desc: "Anyone we just pay or receive money from, like stores, utilities, or the IRS. No contact needed." },
                          ].map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                field.onChange(opt.value);
                                // A General Payee must pick its own type — the
                                // Trade Partner default is never correct for it.
                                if (opt.value === "supplier" && form.getValues("company_type") === "Subcontractor") {
                                  form.setValue("company_type", "");
                                } else if (opt.value === "trade_partner" && !form.getValues("company_type")) {
                                  form.setValue("company_type", "Subcontractor");
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition border-2 ${field.value === opt.value ? "border-primary bg-background" : "border-border bg-background hover:bg-muted"}`}
                            >
                              <span>{opt.label}</span>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex"
                                  >
                                    <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs">{opt.desc}</TooltipContent>
                              </Tooltip>
                            </button>
                          ))}
                        </div>
                      </div>
                    </TooltipProvider>
                  </FormItem>
                )}
              />

              <Tabs defaultValue="company-info" className="w-full">
                <TabsList className={`w-full grid ${isSupplier ? "grid-cols-1" : "grid-cols-3"}`}>
                  <TabsTrigger value="company-info">
                    Company Information <span className="text-destructive ml-1">*</span>
                  </TabsTrigger>
                  {!isSupplier && (
                    <TabsTrigger value="representatives">
                      Representatives <span className="text-destructive ml-1">*</span>
                    </TabsTrigger>
                  )}
                  {!isSupplier && <TabsTrigger value="insurance">Insurance</TabsTrigger>}
                </TabsList>
                
                <TabsContent value="company-info" forceMount className="data-[state=inactive]:hidden space-y-6 mt-6">
                  <div className="grid grid-cols-3 gap-4">
                    <FormField
                      control={form.control}
                      name="company_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Company Name <span className="text-destructive">*</span></FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input 
                                placeholder={isGoogleLoaded ? "Search for company..." : "Enter company name"}
                                className="pl-9"
                                autoComplete="off"
                                {...field}
                                ref={(e) => {
                                  field.ref(e);
                                  (companyNameRef as React.MutableRefObject<HTMLInputElement | null>).current = e;
                                }}
                              />
                            </div>
                          </FormControl>
                          
                          <FormMessage />
                          <DuplicateCompanyWarning 
                            potentialDuplicates={potentialDuplicates} 
                            isChecking={isCheckingDuplicates} 
                          />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="company_type"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Company Type <span className="text-destructive">*</span></FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="Subcontractor">Subcontractor</SelectItem>
                              <SelectItem value="Vendor">Vendor</SelectItem>
                              <SelectItem value="Consultant">Consultant</SelectItem>
                              <SelectItem value="Lender">Lender</SelectItem>
                              <SelectItem value="Municipality">Municipality</SelectItem>
                              <SelectItem value="Utility">Utility</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="space-y-2">
                      <FormLabel>
                        Service Area {isSupplier && <span className="text-destructive">*</span>}
                      </FormLabel>
                      <ServiceAreaSelector
                        selectedAreas={selectedServiceAreas}
                        onAreasChange={(areas) => {
                          setSelectedServiceAreas(areas);
                          setServiceAreaError("");
                        }}
                      />
                      {serviceAreaError && (
                        <p className="text-sm font-medium text-destructive">{serviceAreaError}</p>
                      )}
                    </div>
                  </div>
                  <div className="space-y-4">
                    <FormField
                      control={form.control}
                      name="address_line_1"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <StructuredAddressInput
                              value={{
                                address_line_1: field.value || "",
                                address_line_2: form.watch("address_line_2") || "",
                                city: form.watch("city") || "",
                                state: form.watch("state") || "",
                                zip_code: form.watch("zip_code") || "",
                              }}
                              onChange={(addressData) => {
                                const options = { shouldDirty: true, shouldTouch: true, shouldValidate: true };
                                form.setValue("address_line_1", addressData.address_line_1, options);
                                form.setValue("address_line_2", addressData.address_line_2, options);
                                form.setValue("city", addressData.city, options);
                                form.setValue("state", addressData.state, options);
                                form.setValue("zip_code", addressData.zip_code, options);
                              }}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="phone_number"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone Number</FormLabel>
                          <FormControl>
                            <PhoneInput value={field.value || ""} onChange={field.onChange} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="website"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Website</FormLabel>
                          <FormControl>
                            <Input placeholder="www.example.com" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <FormLabel className={costCodeError ? "text-destructive" : ""}>
                      Associated Cost Codes {!isSupplier && <span className="text-destructive">*</span>}
                    </FormLabel>
                    <CostCodeSelector 
                      selectedCostCodes={selectedCostCodes}
                      onCostCodesChange={handleCostCodesChange}
                    />
                    {costCodeError && (
                      <p className="text-sm font-medium text-destructive">{costCodeError}</p>
                    )}
                  </div>

                </TabsContent>
                
                {!isSupplier && (
                  <TabsContent value="representatives" forceMount className="data-[state=inactive]:hidden space-y-6 mt-6">
                    <div className="space-y-4">
                      <p className="text-sm text-muted-foreground">
                        Fill in the representative information below. Required fields: First Name, Email, Title, and Service Areas.
                      </p>

                      {representativeError && (
                        <p className="text-sm font-medium text-destructive">{representativeError}</p>
                      )}

                      <InlineRepresentativeForm
                        ref={representativeFormRef}
                        companyServiceAreas={companyServiceAreas}
                      />
                    </div>
                  </TabsContent>
                )}
                
              {!isSupplier && (
                <TabsContent value="insurance" forceMount className="data-[state=inactive]:hidden space-y-6 mt-6">
                  <InsuranceContent 
                    companyId={null}
                    homeBuilder=""
                    onExtractedDataChange={handleExtractedDataChange}
                  />
                </TabsContent>
              )}
              </Tabs>

              <div className="flex justify-end space-x-4 pt-4 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit"
                  disabled={createCompanyMutation.isPending}
                >
                  {createCompanyMutation.isPending ? "Creating..." : "Create Company"}
                </Button>
              </div>
            </form>
          </Form>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
